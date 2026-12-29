using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace CrimeEngine.Core.Ai
{
    /// <summary>
    /// Lets a language model shape a case and voice its people without ever trusting it with the facts. The model
    /// proposes an idea, the generator builds and proves the case, and the model may then rephrase lines that
    /// <see cref="TextGuard"/> compares with the original. Any failure falls back to the game's own writing.
    /// </summary>
    public sealed class AiDirector
    {
        private const int LinesPerRequest = 24;

        private readonly IAiGateway _gateway;

        public AiDirector(IAiGateway gateway)
        {
            _gateway = gateway ?? throw new ArgumentNullException(nameof(gateway));
        }

        /// <summary>What was rejected or failed, for the log. Never shown to the player, because it can name people.</summary>
        public event Action<string> Diagnostic;

        public bool IsAvailable => _gateway.IsAvailable;

        /// <summary>Creates a case, with the model's help when it answers in time.</summary>
        /// <param name="seed">Decides everything the model does not.</param>
        /// <param name="difficulty">1 to 3.</param>
        /// <param name="category">Null to leave the choice open.</param>
        /// <param name="progress">Receives 0..1 while the case is written.</param>
        /// <param name="token">Cancels the model calls. A case is still returned.</param>
        public async Task<InvestigationSession> BeginCaseAsync(
            ulong seed, int difficulty, CrimeCategory? category, IProgress<float> progress, CancellationToken token)
        {
            progress?.Report(0.05f);
            if (!_gateway.IsAvailable)
            {
                CaseFile offline = await Task.Run(() => CaseGenerator.Generate(seed, difficulty, category));
                progress?.Report(1f);
                return InvestigationSession.Open(offline);
            }

            CaseConcept concept = await ProposeConceptAsync(seed, difficulty, category, token);
            progress?.Report(0.25f);
            CaseFile file = await Task.Run(() => Build(seed, difficulty, category, concept));
            progress?.Report(0.35f);
            await RephraseAsync(file, progress, token);
            progress?.Report(1f);
            return InvestigationSession.Open(file);
        }

        /// <summary>Answers a typed question. The model only decides what was meant; the case decides the answer.</summary>
        public async Task<InterviewTurn> AskFreelyAsync(InvestigationSession session, Interview interview, string typed, CancellationToken token)
        {
            InterviewQuestion match = interview.MatchQuestion(typed);
            if (match == null && _gateway.IsAvailable)
            {
                match = await FindIntentAsync(interview, typed, token);
            }

            if (match != null)
            {
                return interview.Ask(match.Id, typed);
            }

            string reply = _gateway.IsAvailable ? await ImproviseAsync(session, interview, typed, token) : null;
            return interview.Chat(typed, reply);
        }

        /// <summary>Says a reply in the person's own voice. Returns the original when the new wording changes anything.</summary>
        public async Task<string> VoiceAsync(InvestigationSession session, Interview interview, InterviewTurn turn, CancellationToken token)
        {
            if (!_gateway.IsAvailable)
            {
                return turn.Reply;
            }

            JObject request = Portrait(session, interview);
            request["mode"] = "rephrase";
            request["detective"] = turn.DetectiveLine;
            request["line"] = turn.Reply;
            request["emotion"] = turn.Performance.Emotion.ToString();
            request["tone"] = turn.Performance.Tone.ToString();
            string line = (string)(await CallAsync(AiOperations.Dialogue, request, token))?["line"];
            if (line == null)
            {
                return turn.Reply;
            }

            if (new TextGuard(session.Context.File).Accepts(turn.Reply, line, out string reason))
            {
                return line.Trim();
            }

            Report("dialogue", reason);
            return turn.Reply;
        }

        /// <summary>
        /// Has the prosecutor read the detective's reasoning. A well argued request can earn a few points, but it can
        /// never replace evidence.
        /// </summary>
        public async Task ReviewAsync(InvestigationSession session, WarrantRequest request, CancellationToken token)
        {
            if (!_gateway.IsAvailable || string.IsNullOrWhiteSpace(request.Rationale))
            {
                return;
            }

            var attached = new HashSet<string>(request.EvidenceIds.Concat(request.StatementIds));
            var json = new JObject
            {
                ["measure"] = Labels.Of(request.Kind),
                ["target"] = request.TargetId == null ? null : session.Context.File.FindCharacter(request.TargetId)?.Name,
                ["rationale"] = request.Rationale,
                ["exhibits"] = new JArray(session.Prosecutor.Exhibits.Where(e => attached.Contains(e.Id)).Select(e => new JObject
                {
                    ["title"] = e.Title, ["detail"] = e.Detail, ["testimony"] = e.IsTestimony
                }))
            };
            JObject answer = await CallAsync(AiOperations.Review, json, token);
            if (answer == null || answer["points"]?.Type != JTokenType.Integer)
            {
                return;
            }

            string remark = (string)answer["remark"];
            string known = request.Rationale + " " + json["target"] + " " + string.Join(" ", json["exhibits"].Select(e => (string)e["title"] + " " + (string)e["detail"]));
            if (remark != null && !new TextGuard(session.Context.File).AcceptsSmallTalk(known, remark, out string reason))
            {
                Report("review", reason);
                remark = null;
            }

            request.Review = new ArgumentReview { Points = (int)answer["points"], Remark = remark };
        }

        private async Task<CaseConcept> ProposeConceptAsync(ulong seed, int difficulty, CrimeCategory? category, CancellationToken token)
        {
            CaseConcept draft = ConceptPlanner.Plan(new DeterministicRandom(seed).Fork("concept"), category, Math.Max(1, Math.Min(3, difficulty)));
            var request = new JObject
            {
                ["difficulty"] = draft.Difficulty,
                ["category"] = category?.ToString(),
                ["starting_point"] = JObject.FromObject(draft, Serializer),
                ["options"] = new JObject
                {
                    ["category"] = Names<CrimeCategory>(),
                    ["environment"] = new JArray(Enum.GetValues(typeof(CrimeCategory)).Cast<CrimeCategory>()
                        .SelectMany(PlaceBank.CrimeEnvironments).Distinct().Select(e => e.ToString())),
                    ["motive"] = Names<MotiveKind>(),
                    ["method"] = Names<MethodKind>(),
                    ["deception"] = Names<DeceptionKind>(),
                    ["reporter"] = Names<ReporterMode>()
                }
            };
            JObject answer = await CallAsync(AiOperations.Concept, request, token);
            if (answer == null)
            {
                return draft;
            }

            draft.Category = category ?? Read(answer, "category", draft.Category);
            draft.Secondary = Enum.TryParse((string)answer["secondary"], out CrimeCategory second) ? second : (CrimeCategory?)null;
            draft.Environment = Read(answer, "environment", draft.Environment);
            draft.Motive = Read(answer, "motive", draft.Motive);
            draft.Method = Read(answer, "method", draft.Method);
            draft.Deception = Read(answer, "deception", draft.Deception);
            draft.Reporter = Read(answer, "reporter", draft.Reporter);
            draft.CulpritCount = answer["culpritCount"]?.Type == JTokenType.Integer ? (int)answer["culpritCount"] : draft.CulpritCount;
            draft.CastSize = answer["castSize"]?.Type == JTokenType.Integer ? (int)answer["castSize"] : draft.CastSize;
            return draft;
        }

        private CaseFile Build(ulong seed, int difficulty, CrimeCategory? category, CaseConcept concept)
        {
            try
            {
                return CaseGenerator.Generate(seed, concept);
            }
            catch (InvalidOperationException exception)
            {
                Report("concept", exception.Message);
                return CaseGenerator.Generate(seed, difficulty, category);
            }
        }

        private async Task RephraseAsync(CaseFile file, IProgress<float> progress, CancellationToken token)
        {
            var guard = new TextGuard(file);
            List<NarrativeSlot> slots = NarrativeSlot.Collect(file);
            int requests = (slots.Count + LinesPerRequest - 1) / LinesPerRequest;
            int finished = 0;
            var calls = new List<Task>();
            for (int i = 0; i < requests; i++)
            {
                List<NarrativeSlot> part = slots.Skip(i * LinesPerRequest).Take(LinesPerRequest).ToList();
                calls.Add(RephraseAsync(file, guard, part, () => progress?.Report(0.35f + 0.6f * ++finished / requests), token));
            }

            await Task.WhenAll(calls);
        }

        private async Task RephraseAsync(CaseFile file, TextGuard guard, List<NarrativeSlot> slots, Action finished, CancellationToken token)
        {
            var request = new JObject
            {
                ["setting"] = file.Briefing,
                ["lines"] = new JArray(slots.Select(s => s.ToJson()))
            };
            JObject answer = await CallAsync(AiOperations.Narrative, request, token);
            if (answer?["lines"] is JArray lines)
            {
                foreach (JObject line in lines.OfType<JObject>())
                {
                    NarrativeSlot slot = slots.FirstOrDefault(s => s.Id == (string)line["id"]);
                    string text = ((string)line["text"])?.Trim();
                    if (slot == null || text == null)
                    {
                        continue;
                    }

                    if (guard.Accepts(slot.Text, text, out string reason))
                    {
                        slot.Apply(text);
                    }
                    else
                    {
                        Report("narrative/" + slot.Id, reason);
                    }
                }
            }

            finished();
        }

        private async Task<InterviewQuestion> FindIntentAsync(Interview interview, string typed, CancellationToken token)
        {
            IReadOnlyList<InterviewQuestion> open = interview.Questions;
            var request = new JObject
            {
                ["question"] = typed,
                ["options"] = new JArray(open.Select(q => new JObject { ["id"] = q.Id, ["text"] = q.Text }))
            };
            string id = (string)(await CallAsync(AiOperations.Intent, request, token))?["id"];
            return id == null ? null : open.FirstOrDefault(q => q.Id == id);
        }

        private async Task<string> ImproviseAsync(InvestigationSession session, Interview interview, string typed, CancellationToken token)
        {
            JObject request = Portrait(session, interview);
            request["mode"] = "smalltalk";
            request["detective"] = typed;
            string line = (string)(await CallAsync(AiOperations.Dialogue, request, token))?["line"];
            if (line == null)
            {
                return null;
            }

            if (new TextGuard(session.Context.File).AcceptsSmallTalk(typed, line, out string reason))
            {
                return line.Trim();
            }

            Report("smalltalk", reason);
            return null;
        }

        /// <summary>Who is speaking and how they feel. Whether they are guilty is not included.</summary>
        private static JObject Portrait(InvestigationSession session, Interview interview)
        {
            Character person = session.Context.File.FindCharacter(interview.PersonId);
            return new JObject
            {
                ["person"] = new JObject
                {
                    ["name"] = person.Name,
                    ["gender"] = person.Gender.ToString(),
                    ["age"] = person.Age,
                    ["occupation"] = person.Occupation,
                    ["relation"] = person.Relation,
                    ["temperament"] = NarrativeSlot.Temperament(person.Personality)
                },
                ["demeanour"] = interview.Demeanour,
                ["transcript"] = new JArray(interview.Transcript.Skip(Math.Max(0, interview.Transcript.Count - 8))
                    .Select(l => l.Speaker + ": " + l.Text))
            };
        }

        /// <summary>Calls the gateway. Returns null instead of throwing, because no line of the game depends on it.</summary>
        private async Task<JObject> CallAsync(string operation, JObject request, CancellationToken token)
        {
            try
            {
                string answer = await _gateway.RequestAsync(operation, request.ToString(Formatting.None), token);
                return JObject.Parse(answer);
            }
            catch (Exception exception) when (!(exception is OutOfMemoryException))
            {
                Report(operation, exception.Message);
                return null;
            }
        }

        private void Report(string operation, string problem)
        {
            Diagnostic?.Invoke(operation + ": " + problem);
        }

        private static T Read<T>(JObject source, string name, T fallback)
            where T : struct
        {
            return Enum.TryParse((string)source[name], out T value) && Enum.IsDefined(typeof(T), value) ? value : fallback;
        }

        private static JArray Names<T>()
        {
            return new JArray(Enum.GetNames(typeof(T)));
        }

        private static readonly JsonSerializer Serializer = JsonSerializer.Create(new JsonSerializerSettings
        {
            ContractResolver = new Newtonsoft.Json.Serialization.CamelCasePropertyNamesContractResolver(),
            Converters = { new Newtonsoft.Json.Converters.StringEnumConverter() }
        });
    }
}
