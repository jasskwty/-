using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices.JavaScript;
using System.Threading;
using System.Threading.Tasks;
using CrimeEngine.Core.Ai;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using CrimeEngine.Core.Security;
using Newtonsoft.Json;
using Newtonsoft.Json.Converters;
using Newtonsoft.Json.Linq;
using Newtonsoft.Json.Serialization;

namespace CrimeEngine.Web
{
    /// <summary>
    /// The only door between the page and the case. The page asks by name and gets JSON back. It never sees the truth of
    /// the case, only what the detective has found out.
    /// </summary>
    public static partial class Program
    {
        private static readonly JsonSerializer Writer = CreateWriter();
        private static readonly List<object> Events = new List<object>();
        private static readonly AiDirector Director = new AiDirector(new Gateway());
        private static InvestigationSession _session;
        private static Interview _interview;

        public static void Main()
        {
        }

        [JSExport]
        public static string Call(string name, string arguments)
        {
            try
            {
                JObject given = string.IsNullOrEmpty(arguments) ? new JObject() : JObject.Parse(arguments);
                return Answer(Run(name, given));
            }
            catch (Exception error)
            {
                return Problem(error);
            }
        }

        private static string Answer(object result)
        {
            var answer = new JObject { ["ok"] = true, ["value"] = result == null ? JValue.CreateNull() : JToken.FromObject(result, Writer) };
            if (Events.Count > 0)
            {
                answer["events"] = JToken.FromObject(Events, Writer);
                Events.Clear();
            }

            answer["closed"] = _session != null && _session.IsClosed;
            return answer.ToString(Formatting.None);
        }

        private static string Problem(Exception error)
        {
            return new JObject { ["ok"] = false, ["error"] = error.GetType().Name + ": " + error.Message }.ToString(Formatting.None);
        }

        /// <summary>The requests that may ask Claude first. Without it they answer from the rules of the game alone.</summary>
        [JSExport]
        public static async Task<string> CallAsync(string name, string arguments)
        {
            try
            {
                JObject given = JObject.Parse(arguments);
                object result = name == "say"
                    ? Turn(await Director.AskFreelyAsync(_session, _interview, Text(given, "text"), CancellationToken.None))
                    : await Warrant(given);
                return Answer(result);
            }
            catch (Exception error)
            {
                return Problem(error);
            }
        }

        [JSImport("ask", "page")]
        internal static partial Task<string> AskPage(string operation, string request);

        [JSImport("hasClaude", "page")]
        internal static partial bool HasClaude();

        private sealed class Gateway : IAiGateway
        {
            public bool IsAvailable => HasClaude();

            public Task<string> RequestAsync(string operation, string requestJson, CancellationToken token)
            {
                return AskPage(operation, requestJson);
            }
        }

        private static JsonSerializer CreateWriter()
        {
            var writer = new JsonSerializer { ContractResolver = new CamelCasePropertyNamesContractResolver() };
            writer.Converters.Add(new StringEnumConverter());
            writer.Converters.Add(new GameTimeJsonConverter());
            return writer;
        }

        private static object Run(string name, JObject a)
        {
            switch (name)
            {
                case "begin": return Begin(a);
                case "load": return Load(a);
                case "save": return Convert.ToBase64String(_session.Save(new CaseVault(Convert.FromBase64String(Text(a, "secret")))));
                case "secret": return Convert.ToBase64String(CaseVault.CreateSecret());
                case "dossier": return _session.Dossier;
                case "status": return Status();
                case "travel": return Say(_session.Scene.TravelTo(Text(a, "id")));
                case "locations": return Locations();
                case "placements": return Placements(Text(a, "id"));
                case "inventory": return Inventory();
                case "discover": return Say(_session.Scene.Discover(Text(a, "id")));
                case "photograph": return Say(_session.Scene.Photograph(Text(a, "id")));
                case "collect": return Say(_session.Scene.Collect(Text(a, "id")));
                case "examine": return Item(_session.Scene.Examine(Text(a, "id")));
                case "item": return Item(_session.Scene.FindEvidence(Text(a, "id")));
                case "people": return People();
                case "statements": return _session.People.Statements;
                case "lab": return Lab();
                case "tests": return Tests(Text(a, "id"));
                case "submit": return Say(_session.Lab.Submit(Text(a, "id"), Value<LabTestKind>(a, "test")));
                case "sample": return Say(_session.Lab.RequestVoluntarySample(Text(a, "id")));
                case "wait": return Wait(a);
                case "prosecutor": return Prosecutor();
                case "doubt": return ArgumentRules.FindDoubt(Text(a, "text") ?? string.Empty);
                case "meet": return Meet(Text(a, "id"));
                case "interview": return Room();
                case "ask": return Turn(_interview.Ask(Text(a, "id")));
                case "move": return Turn(_interview.Make(Value<InterviewMove>(a, "move")));
                case "accuse": return Turn(_interview.Accuse(Text(a, "id")));
                case "revisit": return Turn(_interview.Revisit(Text(a, "id")));
                case "leave": _session.Interrogation.End(); _interview = null; return true;
                case "board": return Board();
                case "pin": _session.Board.MovePin(Text(a, "id"), (float)a["x"], (float)a["y"]); return true;
                case "connect": return _session.Board.Connect(Text(a, "from"), Text(a, "to"));
                case "disconnect": _session.Board.Disconnect(Text(a, "from"), Text(a, "to")); return true;
                case "court": return Choices();
                case "indict": return Indict(a);
                case "verdict": return _session.Court.Verdict;
                case "advice": return _session.Advisor.Leads;
                case "journal": return _session.Journal.Select(j => new { at = Stamp(j.At), text = j.Text }).ToList();
                default: throw new ArgumentException("Unknown request " + name);
            }
        }

        private static object Begin(JObject a)
        {
            CrimeCategory? category = a["category"]?.Type == JTokenType.String ? Value<CrimeCategory>(a, "category") : (CrimeCategory?)null;
            Open(InvestigationSession.Begin(ulong.Parse(Text(a, "seed")), (int)a["difficulty"], category));
            return _session.Dossier;
        }

        private static object Load(JObject a)
        {
            Open(InvestigationSession.Load(Convert.FromBase64String(Text(a, "data")), new CaseVault(Convert.FromBase64String(Text(a, "secret")))));
            return _session.Dossier;
        }

        private static void Open(InvestigationSession session)
        {
            Events.Clear();
            _interview = null;
            _session = session;
            _session.EventRaised += e => Events.Add(new { kind = e.Kind, title = e.Title, text = e.Text, subjectId = e.SubjectId });
        }

        private static object Status()
        {
            CaseClock clock = _session.Clock;
            return new
            {
                clock = clock.ClockText,
                date = clock.DateText,
                left = clock.TimeLeftText,
                minutesLeft = clock.MinutesLeft,
                hour = clock.Now.HourOfDay,
                place = _session.Scene.Current,
                searchComplete = _session.Scene.IsSearchComplete(_session.Scene.Current.Id),
                difficulty = _session.Difficulty
            };
        }

        private static object Locations()
        {
            return _session.Scene.Locations.Select(l => new { view = l, travel = CaseCalendar.Duration(l.TravelMinutes), isHere = l.Id == _session.Scene.Current.Id }).ToList();
        }

        private static object Placements(string id)
        {
            return _session.Scene.Placements(id).Select(p => new
            {
                id = p.EvidenceId,
                model = p.ModelId,
                anchor = p.Anchor,
                slot = p.Slot,
                method = p.Discovery,
                found = p.IsDiscovered,
                collected = p.IsCollected,
                seed = p.VariationSeed,
                stays = EvidenceModels.StaysInPlace(p.ModelId),
                trace = EvidenceModels.IsSurfaceTrace(p.ModelId),
                dwell = DiscoveryRules.DwellSeconds(p.Discovery),
                reach = DiscoveryRules.MaxDistance(p.Discovery, p.Anchor),
                tool = DiscoveryRules.RequiredTool(p.Discovery),
                covered = DiscoveryRules.NeedsUncovering(p.Anchor),
                name = p.IsDiscovered ? _session.Scene.FindEvidence(p.EvidenceId)?.Name : null
            }).ToList();
        }

        private static object Inventory()
        {
            var testable = new HashSet<string>(_session.Lab.TestableEvidence);
            return _session.Scene.Inventory.Select(i => Item(i, testable.Contains(i.Id))).ToList();
        }

        private static object Item(EvidenceView item, bool testable = false)
        {
            return item == null ? null : new { view = item, at = Stamp(item.DiscoveredAt), testable, stays = EvidenceModels.StaysInPlace(item.ModelId), trace = EvidenceModels.IsSurfaceTrace(item.ModelId) };
        }

        private static object People()
        {
            return _session.People.All.Select(f => new
            {
                file = f,
                custody = f.InCustody ? Stamp(f.CustodyEndsAt) : null,
                meet = Say(_session.Interrogation.CanMeet(f.Person.Id)),
                wait = _session.Interrogation.MinutesUntilAvailable(f.Person.Id)
            }).ToList();
        }

        private static object Lab()
        {
            return new
            {
                reports = _session.Lab.Reports.Select(r => new { view = r, at = Stamp(r.IssuedAt) }).ToList(),
                jobs = _session.Lab.Jobs.Select(j => new { view = j, ready = Stamp(j.ReadyAt) }).ToList()
            };
        }

        private static object Tests(string id)
        {
            return _session.Lab.OptionsFor(id).Select(o => new
            {
                test = o.Test,
                name = o.Name,
                state = o.State,
                hours = CaseCalendar.Duration((int)Math.Round(o.Hours * 60)),
                ready = o.State == LabTestState.Running ? Stamp(o.ReadyAt) : null
            }).ToList();
        }

        private static object Wait(JObject a)
        {
            int minutes = (int?)a["minutes"] ?? 0;
            if (minutes > 0)
            {
                _session.Clock.Advance(minutes);
            }
            else
            {
                minutes = _session.Clock.WaitForNext();
            }

            return new { minutes, text = CaseCalendar.Duration(minutes) };
        }

        private static object Prosecutor()
        {
            var kinds = ((WarrantKind[])Enum.GetValues(typeof(WarrantKind))).Select(k => new { kind = k, name = Labels.Of(k), targets = Targets(k) }).ToList();
            return new
            {
                kinds,
                exhibits = _session.Prosecutor.Exhibits,
                review = CaseCalendar.Duration(_session.Prosecutor.ReviewMinutes),
                decisions = _session.Prosecutor.Decisions.Select(d => new { view = d, kindName = Labels.Of(d.Kind), at = Stamp(d.DecidedAt) }).ToList()
            };
        }

        private static object Targets(WarrantKind kind)
        {
            IEnumerable<KeyValuePair<string, string>> targets;
            if (kind == WarrantKind.SurveillanceFootage)
            {
                targets = new[] { new KeyValuePair<string, string>("scene", _session.Scene.Find(KnownPlaces.CrimeScene).Name) };
            }
            else if (kind == WarrantKind.SearchStorage)
            {
                targets = _session.Scene.Locations.Where(l => l.Environment == EnvironmentKind.StorageUnit && !l.IsAccessible).Select(l => new KeyValuePair<string, string>(l.Id, l.Name));
            }
            else
            {
                targets = _session.People.All.Select(f => new KeyValuePair<string, string>(f.Person.Id, f.Person.Name));
            }

            return targets.Select(t => new { id = t.Key, name = t.Value, granted = _session.Prosecutor.IsGranted(kind, t.Key == "scene" ? null : t.Key) }).ToList();
        }

        private static async Task<object> Warrant(JObject a)
        {
            var request = new WarrantRequest { Kind = Value<WarrantKind>(a, "kind"), TargetId = Text(a, "target") == "scene" ? null : Text(a, "target"), Rationale = Text(a, "reason") ?? string.Empty };
            var chosen = new HashSet<string>(a["exhibits"].Select(t => (string)t));
            foreach (Exhibit exhibit in _session.Prosecutor.Exhibits.Where(e => chosen.Contains(e.Id)))
            {
                (exhibit.IsTestimony ? request.StatementIds : request.EvidenceIds).Add(exhibit.Id);
            }

            await Director.ReviewAsync(_session, request, CancellationToken.None);
            WarrantDecision decision = _session.Prosecutor.Request(request);
            return new { view = decision, kindName = Labels.Of(decision.Kind), at = Stamp(decision.DecidedAt) };
        }

        private static object Meet(string id)
        {
            ActionResult allowed = _session.Interrogation.CanMeet(id);
            if (!allowed.Success)
            {
                return new { ok = false, message = allowed.Message };
            }

            _interview = _session.Interrogation.Begin(id);
            return new { ok = true, message = (string)null };
        }

        private static object Room()
        {
            return new
            {
                person = _session.People.Find(_interview.PersonId).Person,
                tension = _interview.Tension,
                demeanour = _interview.Demeanour,
                isOver = _interview.IsOver,
                rightsRead = _interview.RightsRead,
                lawyer = _interview.LawyerPresent,
                confessed = _interview.HasConfessed,
                questions = _interview.Questions,
                transcript = _interview.Transcript,
                clock = _session.Clock.ClockText
            };
        }

        private static object Turn(InterviewTurn turn)
        {
            return new { turn, tension = _interview.Tension, isOver = turn.EndsInterview || _interview.IsOver };
        }

        private static object Board()
        {
            _session.Board.Refresh();
            return new { nodes = _session.Board.Nodes, links = _session.Board.Links, timeline = _session.Board.Timeline };
        }

        private static object Choices()
        {
            return new
            {
                motives = _session.Court.Motives.Select(m => new { id = m, name = Labels.Of(m) }).ToList(),
                methods = _session.Court.Methods.Select(m => new { id = m, name = Labels.Of(m) }).ToList(),
                exhibits = _session.Prosecutor.Exhibits
            };
        }

        private static object Indict(JObject a)
        {
            return _session.Court.Indict(new Indictment
            {
                AccusedIds = a["accused"].Select(t => (string)t).ToList(),
                Motive = Value<MotiveKind>(a, "motive"),
                Method = Value<MethodKind>(a, "method"),
                EvidenceIds = a["exhibits"].Select(t => (string)t).ToList()
            });
        }

        private static object Say(ActionResult result)
        {
            return new { ok = result.Success, message = result.Message };
        }

        private static string Stamp(GameTime time)
        {
            return _session.Clock.Calendar.Full(time);
        }

        private static string Text(JObject a, string key)
        {
            return (string)a[key];
        }

        private static T Value<T>(JObject a, string key) where T : struct
        {
            return (T)Enum.Parse(typeof(T), (string)a[key], true);
        }
    }
}
