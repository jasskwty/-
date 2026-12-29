using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Generation.Directors;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    public enum InterviewMove
    {
        Believe,
        Doubt,
        Silence,
        Empathize,
        Pressure,
        ReadRights
    }

    /// <summary>Something the detective can ask.</summary>
    public sealed class InterviewQuestion
    {
        public string Id { get; set; }

        public string Text { get; set; }

        public TopicKind Topic { get; set; }

        public string TopicLabel { get; set; }

        /// <summary>Set when the question is about an item.</summary>
        public string EvidenceId { get; set; }

        public string EvidenceName { get; set; }

        public bool WasAsked { get; set; }
    }

    /// <summary>One exchange: what the detective did and what came back.</summary>
    public sealed class InterviewTurn
    {
        public string DetectiveLine { get; set; }

        public string Reply { get; set; }

        /// <summary>The statement now on the table, which the detective can believe, doubt or refute. Null for small talk.</summary>
        public string StatementId { get; set; }

        public ReactionKind Reaction { get; set; }

        public Performance Performance { get; set; }

        /// <summary>One line about what changed, or null.</summary>
        public string Note { get; set; }

        public bool EndsInterview { get; set; }
    }

    /// <summary>A line of the written record.</summary>
    public sealed class TranscriptLine
    {
        public bool IsDetective { get; set; }

        public string Speaker { get; set; }

        public string Text { get; set; }
    }

    /// <summary>
    /// One session in the interrogation room. Words move four things, stress, composure, trust and hostility, and only
    /// evidence that really refutes a statement can break it.
    /// </summary>
    public sealed class Interview
    {
        internal const double SolidProof = 0.5;
        internal const string GenericPrefix = "ASK:";

        private const int UnfoundedLimit = 3;
        private const double ConfidesAt = 70;

        private readonly CaseContext _context;
        private readonly CaseClock _clock;
        private readonly Character _person;
        private readonly MindState _mind;
        private readonly List<TranscriptLine> _transcript = new List<TranscriptLine>();
        private readonly Dictionary<string, string> _genericAnswers = new Dictionary<string, string>();
        private readonly Dictionary<string, int> _moves = new Dictionary<string, int>();
        private string _onTable;

        internal Interview(CaseContext context, CaseClock clock, Character person)
        {
            _context = context;
            _clock = clock;
            _person = person;
            _mind = context.MindOf(person.Id);
        }

        public string PersonId => _person.Id;

        public bool IsOver { get; private set; }

        public bool RightsRead => _mind.RightsRead;

        public bool LawyerPresent => _mind.LawyerPresent;

        public bool HasConfessed => _mind.Confessed;

        /// <summary>0..1. Drives the clock on the wall, the music and the depth of field.</summary>
        public float Tension => (float)Math.Max(0, Math.Min(1, _mind.Stress * 0.0065 + _mind.Hostility * 0.002 + (100 - _mind.Composure) * 0.0035));

        /// <summary>What an observer behind the glass would say. Deliberately coarse.</summary>
        public string Demeanour
        {
            get
            {
                if (_mind.Hostility > 65)
                {
                    return _person.G("غاضب", "غاضبة");
                }

                if (_mind.Stress > 75 || _mind.Composure < 25)
                {
                    return "على وشك الانهيار";
                }

                if (_mind.Stress > 48)
                {
                    return _person.G("متوتر", "متوترة");
                }

                if (_mind.Trust > 65)
                {
                    return _person.G("متعاون", "متعاونة");
                }

                return _mind.Stress > 25 ? _person.G("حذر", "حذرة") : _person.G("هادئ", "هادئة");
            }
        }

        public IReadOnlyList<TranscriptLine> Transcript => _transcript;

        /// <summary>Topics that are open now. Everybody can be asked about every item found so far.</summary>
        public IReadOnlyList<InterviewQuestion> Questions
        {
            get
            {
                var questions = new List<InterviewQuestion>();
                foreach (Statement statement in _person.Statements.Where(s => s.IsInitiallyAvailable && s.AboutEvidenceId == null))
                {
                    questions.Add(new InterviewQuestion
                    {
                        Id = statement.Id,
                        Text = statement.Question,
                        Topic = statement.Topic,
                        TopicLabel = Labels.Of(statement.Topic),
                        WasAsked = _context.State.HeardStatements.Contains(statement.Id)
                    });
                }

                foreach (EvidenceItem item in _context.File.Evidence.Where(e => _context.IsDiscovered(e.Id)))
                {
                    Statement about = _person.Statements.FirstOrDefault(s => s.AboutEvidenceId == item.Id);
                    questions.Add(new InterviewQuestion
                    {
                        Id = GenericPrefix + item.Id,
                        Text = StatementDirector.EvidenceQuestion(_person, item),
                        Topic = TopicKind.AboutEvidence,
                        TopicLabel = Labels.Of(TopicKind.AboutEvidence),
                        EvidenceId = item.Id,
                        EvidenceName = item.Name,
                        WasAsked = _genericAnswers.ContainsKey(GenericPrefix + item.Id)
                                   || (about != null && _context.State.HeardStatements.Contains(about.Id))
                    });
                }

                return questions;
            }
        }

        /// <param name="questionId">Id of an open question.</param>
        /// <param name="phrasing">The player's own words, when the question was typed.</param>
        public InterviewTurn Ask(string questionId, string phrasing = null)
        {
            RequireRunning();
            InterviewQuestion question = Questions.FirstOrDefault(q => q.Id == questionId)
                                         ?? throw new ArgumentException("This question is not open: " + questionId + ".");
            string line = string.IsNullOrWhiteSpace(phrasing) ? question.Text : phrasing.Trim();
            Spend(3);
            Statement statement = question.EvidenceId == null
                ? _context.File.FindStatement(question.Id)
                : _person.Statements.FirstOrDefault(s => s.AboutEvidenceId == question.EvidenceId);
            if (statement == null)
            {
                return AnswerAboutUnrelatedItem(question, line);
            }

            bool repeated = !_context.State.HeardStatements.Add(statement.Id);
            _onTable = statement.Id;
            if (statement.IsLie && !IsBroken(statement))
            {
                _mind.Stress = Limit(_mind.Stress + 4 * statement.Weight * (1.2 - _person.Personality.Guile));
            }

            if (!repeated)
            {
                _context.KnowledgeChanged();
                RevealPlaces(statement);
            }

            string text = repeated ? DialogueBank.AlreadyAnswered(Random("repeat")) + " " + statement.Text : statement.Text;
            EmotionKind emotion = question.Topic == TopicKind.Suspicions && _person.Personality.Aggression > 0.6 ? EmotionKind.Contempt : EmotionKind.Neutral;
            return Finish(line, text, ReactionKind.Answered, Act(statement, emotion), null);
        }

        /// <summary>The open question closest to what the player typed, or null.</summary>
        public InterviewQuestion MatchQuestion(string typed)
        {
            return QuestionMatcher.Match(typed, Questions);
        }

        /// <summary>Asks in the player's own words, without any language model.</summary>
        public InterviewTurn AskFreely(string typed)
        {
            InterviewQuestion question = MatchQuestion(typed);
            return question != null ? Ask(question.Id, typed) : Chat(typed, null);
        }

        /// <summary>Talk that touches no open question. It tells the detective nothing about the case.</summary>
        /// <param name="typed">What the detective said.</param>
        /// <param name="reply">A reply written elsewhere, or null for a stock line.</param>
        public InterviewTurn Chat(string typed, string reply)
        {
            RequireRunning();
            Spend(1);
            return Finish(typed.Trim(), reply ?? DialogueBank.Confused(Random("confused")),
                reply == null ? ReactionKind.DidNotUnderstand : ReactionKind.HeldFirm, Act(null, EmotionKind.Neutral), null, keepTable: true);
        }

        /// <summary>Puts an earlier statement back on the table, so a new finding can be held against it.</summary>
        public InterviewTurn Revisit(string statementId)
        {
            RequireRunning();
            Statement statement = _person.Statements.FirstOrDefault(s => s.Id == statementId);
            if (statement == null || !_context.State.HeardStatements.Contains(statementId))
            {
                throw new ArgumentException("This statement was never made: " + statementId + ".");
            }

            Spend(1);
            _onTable = statement.Id;
            string line = _person.G("قلتَ سابقاً: ", "قلتِ سابقاً: ") + "«" + statement.Text + "»";
            string reply = IsBroken(statement)
                ? DialogueBank.Cornered(_person, Random("revisit"))
                : DialogueBank.AlreadyAnswered(Random("revisit"));
            return Finish(line, reply, ReactionKind.Answered, Act(statement, EmotionKind.Neutral), null);
        }

        public InterviewTurn Make(InterviewMove move)
        {
            RequireRunning();
            string line = DialogueBank.DetectiveLine(move, _person);
            if (move == InterviewMove.ReadRights)
            {
                Spend(1);
                _mind.RightsRead = true;
                return Finish(line, DialogueBank.RightsHeard(_person), ReactionKind.Answered, Act(null, EmotionKind.Neutral), null, keepTable: true);
            }

            if (_mind.LawyerPresent && move != InterviewMove.Believe)
            {
                Spend(1);
                return Finish(line, DialogueBank.LawyerObjects(_person), ReactionKind.LawyerStepsIn, Act(null, EmotionKind.Neutral), null, keepTable: true);
            }

            Spend(2);
            Statement statement = _onTable == null ? null : _context.File.FindStatement(_onTable);
            bool lying = statement != null && statement.IsLie && !IsBroken(statement);
            switch (move)
            {
                case InterviewMove.Believe: return Believe(line, statement, lying);
                case InterviewMove.Doubt: return Doubt(line, statement, lying);
                case InterviewMove.Silence: return StaySilent(line, statement, lying);
                case InterviewMove.Empathize: return Empathize(line, statement);
                default: return Press(line, lying);
            }
        }

        /// <summary>
        /// Holds one source against the statement on the table. If it refutes the statement, the story changes. If not,
        /// the detective loses ground.
        /// </summary>
        /// <param name="sourceId">Evidence id, or the id of somebody else's statement.</param>
        public InterviewTurn Accuse(string sourceId)
        {
            RequireRunning();
            if (_onTable == null)
            {
                throw new InvalidOperationException("There is no statement on the table.");
            }

            FactLedger source = _context.Ledger.Restrict(new HashSet<string> { sourceId });
            string sourceName = SourceName(sourceId);
            Spend(3);
            Statement statement = _context.File.FindStatement(_onTable);
            string line = _person.G("هذا يقول غير ما قلتَ: ", "هذا يقول غير ما قلتِ: ") + sourceName + ".";
            bool refutes = statement != null && statement.IsLie && source.KnowsAny(statement.RefutedByFactIds);
            if (!refutes)
            {
                return WrongAccusation(line);
            }

            if (IsBroken(statement))
            {
                return Finish(line, DialogueBank.Cornered(_person, Random("again")), ReactionKind.Rattled, Act(statement, EmotionKind.Fear), null, keepTable: true);
            }

            return Break(line, statement, source);
        }

        public void End()
        {
            IsOver = true;
        }

        private InterviewTurn Break(string line, Statement statement, FactLedger source)
        {
            InvestigationState state = _context.State;
            state.BrokenStatements.Add(statement.Id);
            double grip = 1.0 - 0.35 * _person.Personality.Composure;
            _mind.Stress = Limit(_mind.Stress + 18 + 22 * statement.Weight);
            _mind.Composure = Limit(_mind.Composure - (16 + 26 * statement.Weight) * grip);
            _mind.Hostility = Limit(_mind.Hostility + 4 + 8 * _person.Personality.Aggression);
            _mind.Trust = Limit(_mind.Trust - (statement.Nature == StatementNature.GuiltyLie ? 5 : 0));
            RememberPillars(source);
            _context.Log($"تناقض: {statement.RefutationText}");
            _context.Raise(InvestigationEventKind.ContradictionFound, "انكشف تناقض", statement.RefutationText, _person.Id);
            if (_person.IsCulprit)
            {
                WarnCulprit();
            }

            if (ReadyToConfess())
            {
                return Confess(line);
            }

            Statement revised = statement.RevisedStatementId == null ? null : _context.File.FindStatement(statement.RevisedStatementId);
            if (revised == null)
            {
                InterviewTurn rattled = MaybeLawyer(line);
                return rattled ?? Finish(line, DialogueBank.Cornered(_person, Random("cornered")), ReactionKind.Rattled,
                    Act(statement, EmotionKind.Fear), statement.RefutationText);
            }

            state.HeardStatements.Add(revised.Id);
            _context.KnowledgeChanged();
            RevealPlaces(revised);
            _onTable = revised.Id;
            _context.Raise(InvestigationEventKind.StatementRevised, "تغيّرت الأقوال", revised.Text, _person.Id);
            bool innocentSecret = statement.Nature == StatementNature.SecretCoverLie;
            if (innocentSecret)
            {
                _mind.Trust = Limit(_mind.Trust + 12);
                _mind.Stress = Limit(_mind.Stress - 20);
            }

            return Finish(line, revised.Text, ReactionKind.StoryChanged,
                Act(revised, innocentSecret ? EmotionKind.Sadness : EmotionKind.Fear), statement.RefutationText);
        }

        private InterviewTurn WrongAccusation(string line)
        {
            _mind.UnfoundedAccusations++;
            _context.State.WrongAccusations++;
            _mind.Trust = Limit(_mind.Trust - 12);
            _mind.Hostility = Limit(_mind.Hostility + 14 + 12 * _person.Personality.Aggression);
            _mind.Composure = Limit(_mind.Composure + 5);
            if (!_mind.LawyerPresent && _mind.UnfoundedAccusations >= UnfoundedLimit)
            {
                return CallLawyer(line);
            }

            return LeaveIfFuriousOr(line, DialogueBank.WronglyAccused(_person, Random("wrong")), ReactionKind.Offended,
                EmotionKind.Anger, "الدليل لا يناقض هذه الإفادة.");
        }

        private InterviewTurn Believe(string line, Statement statement, bool lying)
        {
            if (statement == null)
            {
                return Finish(line, DialogueBank.Believed(_person, Random("believe")), ReactionKind.Reassured, Act(null, EmotionKind.Neutral), null, keepTable: true);
            }

            double warmth = _person.Personality.Warmth;
            if (FirstTime("believe/" + statement.Id))
            {
                _mind.Trust = Limit(_mind.Trust + (lying ? 3 : 8 + 4 * warmth));
                _mind.Stress = Limit(_mind.Stress - 5);
                _mind.Hostility = Limit(_mind.Hostility - 5);
                if (lying)
                {
                    _mind.Composure = Limit(_mind.Composure + 4);
                }
            }

            return MaybeConfide(line, statement)
                   ?? Finish(line, DialogueBank.Believed(_person, Random("believe")), ReactionKind.Reassured,
                       Act(null, lying ? EmotionKind.Relief : EmotionKind.Neutral), null, keepTable: true);
        }

        private InterviewTurn Doubt(string line, Statement statement, bool lying)
        {
            double aggression = _person.Personality.Aggression;
            if (lying)
            {
                _mind.Stress = Limit(_mind.Stress + (8 + 14 * statement.Weight) * (1.1 - _person.Personality.Guile * 0.6));
                _mind.Composure = Limit(_mind.Composure - 4 - 6 * statement.Weight);
                _mind.Hostility = Limit(_mind.Hostility + 4 + 6 * aggression);
                _mind.Trust = Limit(_mind.Trust - 4);
            }
            else
            {
                _mind.Stress = Limit(_mind.Stress + 5);
                _mind.Hostility = Limit(_mind.Hostility + 6 + 8 * aggression);
                _mind.Trust = Limit(_mind.Trust - 7);
            }

            EmotionKind emotion = aggression > 0.55 ? EmotionKind.Anger : lying ? EmotionKind.Fear : EmotionKind.Surprise;
            if (IsFurious())
            {
                return Leave(line);
            }

            return Finish(line, DialogueBank.Doubted(_person, Random("doubt")), ReactionKind.HeldFirm,
                Act(statement, emotion), null, keepTable: true);
        }

        private InterviewTurn StaySilent(string line, Statement statement, bool lying)
        {
            int used = ++_mind.SilencesUsed;
            double effect = Math.Max(0.15, 1.0 - used * 0.18);
            if (lying || _mind.Stress > 45)
            {
                _mind.Stress = Limit(_mind.Stress + 8 * effect);
                _mind.Composure = Limit(_mind.Composure - 7 * effect);
            }
            else
            {
                _mind.Hostility = Limit(_mind.Hostility + 2);
            }

            return Finish(line, DialogueBank.Silence(_person, _mind, Random("silence")), ReactionKind.HeldFirm,
                Act(statement, _mind.Stress > 60 ? EmotionKind.Fear : EmotionKind.Neutral), null, keepTable: true);
        }

        private InterviewTurn Empathize(string line, Statement statement)
        {
            int used = Count("empathize");
            double effect = Math.Max(0, 1.0 - (used - 1) * 0.3);
            _mind.Trust = Limit(_mind.Trust + (7 + 6 * _person.Personality.Warmth) * effect);
            _mind.Hostility = Limit(_mind.Hostility - 9 * effect);
            _mind.Stress = Limit(_mind.Stress - 6 * effect);
            return MaybeConfide(line, statement)
                   ?? Finish(line, DialogueBank.Comforted(_person, Random("comfort")), ReactionKind.Reassured,
                       Act(null, _person.Personality.Warmth > 0.4 ? EmotionKind.Sadness : EmotionKind.Neutral), null, keepTable: true);
        }

        private InterviewTurn Press(string line, bool lying)
        {
            _mind.Stress = Limit(_mind.Stress + 13);
            _mind.Composure = Limit(_mind.Composure - (lying ? 9 : 5) * (1.0 - _person.Personality.Composure * 0.5));
            _mind.Hostility = Limit(_mind.Hostility + 12 + 10 * _person.Personality.Aggression);
            _mind.Trust = Limit(_mind.Trust - 10);
            return MaybeLawyer(line)
                   ?? LeaveIfFuriousOr(line, DialogueBank.Pressed(_person, _mind, Random("press")), ReactionKind.HeldFirm,
                       _person.Personality.Aggression > 0.55 ? EmotionKind.Anger : EmotionKind.Fear, null);
        }

        /// <summary>
        /// Trust opens doors that pressure keeps shut: a witness adds what they were asked to keep quiet, and an innocent
        /// person gives up a private secret without being caught in it.
        /// </summary>
        private InterviewTurn MaybeConfide(string line, Statement statement)
        {
            if (_mind.Trust < ConfidesAt)
            {
                return null;
            }

            Statement withDetail = _person.Statements.FirstOrDefault(s =>
                s.TrustedDetail != null && _context.State.HeardStatements.Contains(s.Id) && !_mind.TrustedDetails.Contains(s.Id));
            if (withDetail != null)
            {
                _mind.TrustedDetails.Add(withDetail.Id);
                _context.KnowledgeChanged();
                _context.Log($"{_person.Name}: {withDetail.TrustedDetail}");
                _onTable = withDetail.Id;
                return Finish(line, withDetail.TrustedDetail, ReactionKind.Confided, Act(withDetail, EmotionKind.Relief), "أضيف تفصيل جديد إلى الإفادة.");
            }

            bool coversSecret = statement != null && statement.Nature == StatementNature.SecretCoverLie && !IsBroken(statement);
            if (!coversSecret)
            {
                return null;
            }

            Statement truth = _context.File.FindStatement(statement.RevisedStatementId);
            _context.State.BrokenStatements.Add(statement.Id);
            _context.State.HeardStatements.Add(truth.Id);
            _context.KnowledgeChanged();
            _mind.Stress = Limit(_mind.Stress - 18);
            _onTable = truth.Id;
            _context.Log($"{_person.Name}: {truth.Text}");
            _context.Raise(InvestigationEventKind.StatementRevised, "مصارحة", truth.Text, _person.Id);
            return Finish(line, DialogueBank.FinallyTalks(_person) + " " + truth.Text, ReactionKind.Confided, Act(truth, EmotionKind.Relief), "تغيّرت الأقوال دون مواجهة.");
        }

        private InterviewTurn Confess(string line)
        {
            Statement account = _person.Statements.First(s => s.Topic == TopicKind.FinalAccount);
            _mind.Confessed = true;
            _mind.ConfessionAdmissible = _mind.RightsRead;
            if (!_mind.RightsRead)
            {
                _context.State.ProceduralViolations++;
            }

            _mind.Composure = 0;
            _mind.Stress = 96;
            _context.State.HeardStatements.Add(account.Id);
            _context.KnowledgeChanged();
            _onTable = account.Id;
            _context.Log(_person.G("اعترف ", "اعترفت ") + _person.Name + ".");
            string note = _mind.RightsRead ? null : "الاعتراف سبق تلاوة الحقوق. ستأخذ المحكمة ذلك في الحسبان.";
            _context.Raise(InvestigationEventKind.SuspectConfessed, "اعتراف", _person.Name, _person.Id);
            Performance performance = Act(account, EmotionKind.Sadness);
            performance.Tone = VoiceTone.Breaking;
            performance.EmotionIntensity = 1f;
            return Finish(line, account.Text, ReactionKind.Confessed, performance, note);
        }

        /// <summary>A person stops defending the story when every side of it has been taken away.</summary>
        private bool ReadyToConfess()
        {
            if (_mind.Confessed || !_person.IsCulprit)
            {
                return false;
            }

            HashSet<FactKind> shown = _mind.PresentedPillars;
            if (_person.CulpritRole == CulpritRole.Accomplice)
            {
                return shown.Contains(FactKind.AccompliceLink) && shown.Contains(FactKind.AlibiRefuted);
            }

            bool surrounded = shown.Contains(FactKind.PresenceAtScene) && shown.Contains(FactKind.MeansLinked);
            return surrounded && (shown.Contains(FactKind.MotiveEstablished) || _mind.Composure < 12);
        }

        private void RememberPillars(FactLedger source)
        {
            foreach (FactSupport support in source.About(_person.Id))
            {
                if (support.Strength >= SolidProof || support.IsTestimony)
                {
                    _mind.PresentedPillars.Add(support.Fact.Kind);
                }
            }
        }

        private void WarnCulprit()
        {
            if (!_context.State.CulpritWarned)
            {
                _context.State.CulpritWarned = true;
                _context.State.Incidents.Add(new ScheduledIncident
                {
                    Kind = CaseClock.IncidentDestruction,
                    CharacterId = _context.File.Principal.Id,
                    At = _context.State.Now.AddHours(6)
                });
            }
        }

        private InterviewTurn AnswerAboutUnrelatedItem(InterviewQuestion question, string line)
        {
            EvidenceItem item = _context.File.FindEvidence(question.EvidenceId);
            string answer = EvidenceAnswers.For(item, _person);
            _genericAnswers[question.Id] = answer;
            _onTable = question.Id;
            return Finish(line, answer, ReactionKind.Answered, Act(null, EmotionKind.Neutral), null);
        }

        private InterviewTurn MaybeLawyer(string line)
        {
            bool calculating = _person.Personality.Guile > 0.55 && _mind.Hostility > 72;
            return calculating && !_mind.LawyerPresent ? CallLawyer(line) : null;
        }

        private InterviewTurn CallLawyer(string line)
        {
            _mind.LawyerPresent = true;
            _mind.Hostility = Limit(_mind.Hostility - 30);
            _context.Log($"{_person.Name}: {_person.G("طلب", "طلبت")} حضور محامٍ.");
            _context.Raise(InvestigationEventKind.LawyerRequested, "طلب محامٍ", _person.Name, _person.Id);
            return Finish(line, DialogueBank.AsksForLawyer(Random("lawyer")), ReactionKind.AskedForLawyer, Act(null, EmotionKind.Anger),
                "حضر المحامي. لم يعد ينفع الضغط ولا الصمت، والأدلة وحدها تتكلم.", keepTable: true);
        }

        private bool IsFurious()
        {
            return _mind.Hostility >= 96;
        }

        private InterviewTurn LeaveIfFuriousOr(string line, string reply, ReactionKind reaction, EmotionKind emotion, string note)
        {
            return IsFurious() ? Leave(line) : Finish(line, reply, reaction, Act(null, emotion), note, keepTable: true);
        }

        private InterviewTurn Leave(string line)
        {
            if (_mind.InCustody)
            {
                _mind.Hostility = 70;
                return _mind.LawyerPresent
                    ? Finish(line, DialogueBank.LawyerObjects(_person), ReactionKind.LawyerStepsIn, Act(null, EmotionKind.Anger), null, keepTable: true)
                    : CallLawyer(line);
            }

            _mind.Hostility = 55;
            _mind.UnavailableUntil = _context.State.Now.AddHours(5);
            IsOver = true;
            InterviewTurn turn = Finish(line, DialogueBank.Leaves(Random("leave")), ReactionKind.LeftTheRoom, Act(null, EmotionKind.Anger),
                _person.G("غادر الغرفة. لن يعود قبل خمس ساعات.", "غادرت الغرفة. لن تعود قبل خمس ساعات."));
            turn.EndsInterview = true;
            return turn;
        }

        private InterviewTurn Finish(string line, string reply, ReactionKind reaction, Performance performance, string note, bool keepTable = false)
        {
            _transcript.Add(new TranscriptLine { IsDetective = true, Speaker = "المحقق", Text = line });
            _transcript.Add(new TranscriptLine { Speaker = _person.Name, Text = reply });
            return new InterviewTurn
            {
                DetectiveLine = line,
                Reply = reply,
                StatementId = _onTable,
                Reaction = reaction,
                Performance = performance,
                Note = note,
                EndsInterview = IsOver
            };
        }

        private Performance Act(Statement statement, EmotionKind emotion)
        {
            bool lying = statement != null && statement.IsLie && !IsBroken(statement);
            return BehaviorPlanner.Plan(_person, _mind, lying, statement?.Weight ?? 0.3, emotion, Random("face/" + (statement?.Id ?? "-")));
        }

        private void RevealPlaces(Statement statement)
        {
            foreach (Location location in _context.File.Locations.Where(l => l.RevealedByFactId != null && statement.RevealedFactIds.Contains(l.RevealedByFactId)))
            {
                _context.Raise(InvestigationEventKind.LocationRevealed, "مكان جديد في الملف", location.Name + "، " + location.Address + ".", location.Id);
            }
        }

        private string SourceName(string sourceId)
        {
            EvidenceItem item = _context.File.FindEvidence(sourceId);
            if (item != null)
            {
                return item.Name;
            }

            Statement statement = _context.File.FindStatement(sourceId) ?? throw new ArgumentException("Unknown source " + sourceId + ".");
            return "إفادة " + _context.File.FindCharacter(statement.SpeakerId).Name;
        }

        private bool IsBroken(Statement statement)
        {
            return _context.State.BrokenStatements.Contains(statement.Id);
        }

        private bool FirstTime(string key)
        {
            return Count(key) == 1;
        }

        private int Count(string key)
        {
            _moves.TryGetValue(key, out int count);
            _moves[key] = count + 1;
            return count + 1;
        }

        private DeterministicRandom Random(string label)
        {
            return _context.Random(_person.Id + "/" + label + "/" + _transcript.Count);
        }

        private void Spend(int minutes)
        {
            _clock.Advance(minutes);
        }

        private void RequireRunning()
        {
            _context.RequireOpenCase();
            if (IsOver)
            {
                throw new InvalidOperationException("The interview is over.");
            }
        }

        private static double Limit(double value)
        {
            return value < 0 ? 0 : value > 100 ? 100 : value;
        }
    }
}
