using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    public sealed class BoardNode
    {
        public string Id { get; set; }

        public BoardNodeKind Kind { get; set; }

        public string Title { get; set; }

        public string Detail { get; set; }

        /// <summary>3D model id for evidence, person id for people. Tells the board which picture to pin.</summary>
        public string PictureId { get; set; }

        public BoardPin Pin { get; set; }
    }

    /// <summary>One known moment. The board lays these out along the time thread.</summary>
    public sealed class TimelineEntry
    {
        public GameTime At { get; set; }

        public string Clock { get; set; }

        public string Text { get; set; }

        public string SourceId { get; set; }

        public string PersonId { get; set; }

        /// <summary>False when it is only what somebody claims.</summary>
        public bool IsVerified { get; set; }

        public bool IsRefuted { get; set; }
    }

    /// <summary>
    /// The wall with the red thread. Connecting two cards tells the detective what the file already supports between
    /// them, and stays a hypothesis when it supports nothing.
    /// </summary>
    public sealed class EvidenceBoard
    {
        private readonly CaseContext _context;

        internal EvidenceBoard(CaseContext context)
        {
            _context = context;
        }

        public IReadOnlyList<BoardLink> Links => _context.State.BoardLinks;

        public IReadOnlyList<BoardNode> Nodes
        {
            get
            {
                var nodes = new List<BoardNode>();
                foreach (Character person in _context.File.Characters)
                {
                    nodes.Add(Node(person.Id, BoardNodeKind.Person, person.Name, person.Relation, person.Id));
                }

                foreach (EvidenceItem item in _context.File.Evidence.Where(e => _context.IsDiscovered(e.Id)))
                {
                    nodes.Add(Node(item.Id, BoardNodeKind.Evidence, item.Name, item.Description, item.ModelId));
                }

                foreach (Character person in _context.File.Characters)
                {
                    foreach (Statement statement in person.Statements.Where(s => _context.State.HeardStatements.Contains(s.Id)))
                    {
                        nodes.Add(Node(statement.Id, BoardNodeKind.Statement, "أقوال " + person.Name, statement.Text, person.Id));
                    }
                }

                return nodes;
            }
        }

        public void MovePin(string nodeId, float x, float y)
        {
            _context.State.BoardPins[nodeId] = new BoardPin { X = x, Y = y };
        }

        public BoardLink Connect(string first, string second)
        {
            if (first == second)
            {
                throw new ArgumentException("A card cannot be connected to itself.");
            }

            BoardLink link = Evaluate(Resolve(first), Resolve(second));
            link.From = first;
            link.To = second;
            _context.State.BoardLinks.RemoveAll(l => IsBetween(l, first, second));
            _context.State.BoardLinks.Add(link);
            if (link.Result == BoardLinkResult.Contradiction)
            {
                _context.Raise(InvestigationEventKind.ContradictionFound, "تناقض على اللوحة", link.Explanation, first);
            }

            return link;
        }

        public void Disconnect(string first, string second)
        {
            _context.State.BoardLinks.RemoveAll(l => IsBetween(l, first, second));
        }

        /// <summary>Looks at every thread again. A hypothesis can become a contradiction once a report comes in.</summary>
        public void Refresh()
        {
            foreach (BoardLink link in _context.State.BoardLinks)
            {
                BoardLink current = Evaluate(Resolve(link.From), Resolve(link.To));
                link.Result = current.Result;
                link.Explanation = current.Explanation;
            }
        }

        /// <summary>Everything with a time on it: the call, the established window, records and claims.</summary>
        public IReadOnlyList<TimelineEntry> Timeline
        {
            get
            {
                CaseFile file = _context.File;
                var entries = new List<TimelineEntry>
                {
                    Entry(file.ReportedAt, "وصل البلاغ إلى غرفة العمليات.", null, file.Truth.ReporterId, true)
                };

                if (_context.Ledger.KnowsKind(FactKind.TimeEstablished))
                {
                    entries.Add(Entry(file.Truth.WindowStart, "بداية النطاق الزمني للواقعة.", null, null, true));
                    entries.Add(Entry(file.Truth.WindowEnd, "نهاية النطاق الزمني للواقعة.", null, null, true));
                }

                foreach (EvidenceItem item in file.Evidence.Where(e => _context.IsDiscovered(e.Id)))
                {
                    EvidenceProgress progress = _context.State.Evidence[item.Id];
                    bool readable = progress.Examined && (item.Procedures.Count == 0 || item.DirectFacts.Count > 0 || progress.ResolvedTests.Count > 0);
                    if (!readable)
                    {
                        continue;
                    }

                    foreach (RecordEntry record in item.Records)
                    {
                        Character person = file.FindCharacter(record.CharacterId);
                        string state = record.WasPresent ? person.G("سُجّل وجوده", "سُجّل وجودها") : person.G("لا أثر لوجوده", "لا أثر لوجودها");
                        entries.Add(Entry(record.Time, $"{person.Name}: {state}، {PlaceName(record.PlaceId)}.", item.Id, person.Id, true));
                    }
                }

                foreach (Character person in file.Characters)
                {
                    Statement claim = person.Statements.FirstOrDefault(s => s.Topic == TopicKind.Whereabouts && s.IsInitiallyAvailable);
                    if (claim == null || !_context.State.HeardStatements.Contains(claim.Id) || person.Alibi == null)
                    {
                        continue;
                    }

                    TimelineEntry entry = Entry(person.Alibi.Start,
                        $"{person.G("يقول", "تقول")} {person.Name}: {person.Alibi.PlaceName}، حتى {CaseCalendar.Clock(person.Alibi.End)}.", claim.Id, person.Id, false);
                    entry.IsRefuted = _context.State.BrokenStatements.Contains(claim.Id);
                    entries.Add(entry);
                }

                return entries.OrderBy(e => e.At.Minutes).ToList();
            }
        }

        private BoardLink Evaluate(object first, object second)
        {
            switch (first)
            {
                case EvidenceItem item when second is Statement statement: return Compare(item, statement);
                case Statement statement when second is EvidenceItem item: return Compare(item, statement);
                case EvidenceItem item when second is Character person: return Compare(item, person);
                case Character person when second is EvidenceItem item: return Compare(item, person);
                case Statement statement when second is Statement other: return Compare(statement, other);
                case EvidenceItem item when second is EvidenceItem other: return Compare(item, other);
                case Statement statement when second is Character person: return Compare(statement, person);
                case Character person when second is Statement statement: return Compare(statement, person);
                case Character person when second is Character other: return Compare(person, other);
                default: throw new InvalidOperationException("These two cards cannot be connected.");
            }
        }

        private BoardLink Compare(EvidenceItem item, Statement statement)
        {
            FactLedger source = From(item.Id);
            if (statement.IsLie && source.KnowsAny(statement.RefutedByFactIds))
            {
                return Link(BoardLinkResult.Contradiction, statement.RefutationText);
            }

            bool confirmsAlibi = statement.Topic == TopicKind.Whereabouts && !statement.IsLie
                                 && source.About(statement.SpeakerId).Any(s => s.Fact.Kind == FactKind.AbsenceFromScene && s.Strength >= Interview.SolidProof);
            FactSupport shared = source.Supports.FirstOrDefault(s => statement.RevealedFactIds.Contains(s.Fact.Id));
            if (confirmsAlibi || shared != null)
            {
                return Link(BoardLinkResult.Corroboration, shared != null ? "الدليل يؤيد ما قيل: " + shared.Fact.Text : "السجل يؤيد هذه الإفادة.");
            }

            return Hypothesis();
        }

        private BoardLink Compare(EvidenceItem item, Character person)
        {
            FactSupport best = From(item.Id).About(person.Id).OrderByDescending(s => s.Strength).FirstOrDefault();
            return best == null ? Hypothesis() : Link(BoardLinkResult.Connection, best.Fact.Text);
        }

        private BoardLink Compare(EvidenceItem first, EvidenceItem second)
        {
            if (AreMatched(first, second) || AreMatched(second, first))
            {
                return Link(BoardLinkResult.Connection, $"المختبر طابق بينهما: {first.Name}، {second.Name}.");
            }

            FactLedger other = From(second.Id);
            FactSupport shared = From(first.Id).Supports.FirstOrDefault(s => other.Knows(s.Fact.Id));
            return shared == null
                ? Hypothesis()
                : Link(BoardLinkResult.Corroboration, "مصدران مستقلان يشيران إلى الشيء نفسه: " + shared.Fact.Text);
        }

        private BoardLink Compare(Statement first, Statement second)
        {
            if (first.SpeakerId != second.SpeakerId && (Refutes(first, second) || Refutes(second, first)))
            {
                return Link(BoardLinkResult.Conflict, "الروايتان لا تلتقيان. أحدهما لا يقول الحقيقة، والأقوال وحدها لا تكفي لمعرفة من هو.");
            }

            string shared = first.RevealedFactIds.FirstOrDefault(second.RevealedFactIds.Contains);
            return shared == null || first.SpeakerId == second.SpeakerId
                ? Hypothesis()
                : Link(BoardLinkResult.Corroboration, "شاهدان يقولان الشيء نفسه: " + _context.File.FindFact(shared).Text);
        }

        private BoardLink Compare(Statement statement, Character person)
        {
            if (statement.SpeakerId == person.Id)
            {
                return Link(BoardLinkResult.Connection, $"هذه أقوال {person.Name}.");
            }

            FactSupport about = From(statement.Id).About(person.Id).FirstOrDefault();
            return about == null ? Hypothesis() : Link(BoardLinkResult.Connection, about.Fact.Text);
        }

        private BoardLink Compare(Character first, Character second)
        {
            FactSupport link = _context.Ledger.Supports.FirstOrDefault(s =>
                s.Fact.Kind == FactKind.AccompliceLink
                && ((s.Fact.SubjectId == first.Id && s.Fact.Text.Contains(second.Name)) || (s.Fact.SubjectId == second.Id && s.Fact.Text.Contains(first.Name))));
            return link == null ? Hypothesis() : Link(BoardLinkResult.Connection, link.Fact.Text);
        }

        private bool AreMatched(EvidenceItem first, EvidenceItem second)
        {
            return first.Procedures.Any(p => p.ComparisonEvidenceId == second.Id && _context.State.Evidence[first.Id].ResolvedTests.Contains(p.Kind));
        }

        private static bool Refutes(Statement source, Statement target)
        {
            return target.IsLie && source.RevealedFactIds.Any(target.RefutedByFactIds.Contains);
        }

        private FactLedger From(string sourceId)
        {
            return _context.Ledger.Restrict(new HashSet<string> { sourceId });
        }

        private object Resolve(string id)
        {
            EvidenceItem item = _context.File.FindEvidence(id);
            if (item != null && _context.IsDiscovered(id))
            {
                return item;
            }

            Statement statement = _context.File.FindStatement(id);
            if (statement != null && _context.State.HeardStatements.Contains(id))
            {
                return statement;
            }

            return _context.File.FindCharacter(id) ?? throw new ArgumentException("There is no card with the id " + id + ".");
        }

        private string PlaceName(string placeId)
        {
            Location location = _context.File.FindLocation(placeId);
            if (location != null)
            {
                return location.Name;
            }

            foreach (Character person in _context.File.Characters)
            {
                Whereabouts there = person.TrueWhereabouts.FirstOrDefault(w => w.PlaceId == placeId);
                if (there != null)
                {
                    return there.PlaceName;
                }

                if (person.Alibi != null && person.Alibi.PlaceId == placeId)
                {
                    return person.Alibi.PlaceName;
                }
            }

            return RoadName(placeId);
        }

        private static string RoadName(string placeId)
        {
            if (placeId == Generation.CaseComposition.OutsideSceneId)
            {
                return "الشارع المحاذي للموقع";
            }

            string prefix = Generation.CaseComposition.RoadPrefix;
            return placeId.StartsWith(prefix, StringComparison.Ordinal)
                ? "طريق " + Generation.Content.PlaceBank.Districts[int.Parse(placeId.Substring(prefix.Length), System.Globalization.CultureInfo.InvariantCulture)]
                : "مكان غير محدد";
        }

        private BoardNode Node(string id, BoardNodeKind kind, string title, string detail, string pictureId)
        {
            _context.State.BoardPins.TryGetValue(id, out BoardPin pin);
            return new BoardNode { Id = id, Kind = kind, Title = title, Detail = detail, PictureId = pictureId, Pin = pin };
        }

        private static TimelineEntry Entry(GameTime at, string text, string sourceId, string personId, bool verified)
        {
            return new TimelineEntry { At = at, Clock = CaseCalendar.Clock(at), Text = text, SourceId = sourceId, PersonId = personId, IsVerified = verified };
        }

        private static bool IsBetween(BoardLink link, string first, string second)
        {
            return (link.From == first && link.To == second) || (link.From == second && link.To == first);
        }

        private static BoardLink Hypothesis()
        {
            return Link(BoardLinkResult.Hypothesis, "لا شيء في الملف يثبت هذه الصلة حتى الآن.");
        }

        private static BoardLink Link(BoardLinkResult result, string explanation)
        {
            return new BoardLink { Result = result, Explanation = explanation };
        }
    }
}
