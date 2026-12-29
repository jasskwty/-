using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Validation
{
    /// <summary>
    /// Refuses any case with a hole in it: impossible movements, a record that contradicts the truth, a lie nobody can
    /// break, a leak in the briefing, or an outcome that does not single out the culprit.
    /// </summary>
    internal static class CaseValidator
    {
        public static IReadOnlyList<string> Validate(CaseFile file)
        {
            var issues = new List<string>();
            CheckReferences(file, issues);
            CheckTexts(file, issues);
            CheckWhereabouts(file, issues);
            CheckRecords(file, issues);
            CheckAnchors(file, issues);
            CheckLeaks(file, issues);
            if (issues.Count == 0)
            {
                CheckSolvability(file, issues);
            }

            return issues;
        }

        private static void CheckReferences(CaseFile file, List<string> issues)
        {
            var ids = new HashSet<string>();
            foreach (string id in file.Characters.Select(c => c.Id).Concat(file.Evidence.Select(e => e.Id))
                         .Concat(file.Facts.Select(f => f.Id)).Concat(file.Locations.Select(l => l.Id))
                         .Concat(file.Characters.SelectMany(c => c.Statements).Select(s => s.Id)))
            {
                if (!ids.Add(id))
                {
                    issues.Add("Duplicate id " + id + ".");
                }
            }

            foreach (EvidenceItem item in file.Evidence)
            {
                foreach (FactLink link in item.AllFacts)
                {
                    if (file.FindFact(link.FactId) == null)
                    {
                        issues.Add("Evidence " + item.Id + " links to a missing fact.");
                    }

                    if (link.Strength <= 0 || link.Strength > 1)
                    {
                        issues.Add("Evidence " + item.Id + " has an impossible strength.");
                    }
                }

                foreach (LabProcedure procedure in item.Procedures)
                {
                    if (procedure.ReferenceOf != null && file.FindCharacter(procedure.ReferenceOf) == null)
                    {
                        issues.Add("Evidence " + item.Id + " needs a sample from nobody.");
                    }

                    if (procedure.ComparisonEvidenceId != null && file.FindEvidence(procedure.ComparisonEvidenceId) == null)
                    {
                        issues.Add("Evidence " + item.Id + " is compared with a missing item.");
                    }

                    if (procedure.NeedsComparison && string.IsNullOrEmpty(procedure.UnmatchedConclusion))
                    {
                        issues.Add("Evidence " + item.Id + " has no wording for a missing comparison.");
                    }
                }

                if (item.Procedures.Select(p => p.Kind).Distinct().Count() != item.Procedures.Count)
                {
                    issues.Add("Evidence " + item.Id + " lists the same test twice.");
                }

                if (item.RequiredStatementId != null && file.FindStatement(item.RequiredStatementId) == null)
                {
                    issues.Add("Record " + item.Id + " waits for a missing statement.");
                }

                if (item.DeliveredBy == WarrantKind.AlibiRecords && item.RequiredStatementId == null)
                {
                    issues.Add("Record " + item.Id + " checks an alibi nobody gave.");
                }
            }

            foreach (Statement statement in file.Characters.SelectMany(c => c.Statements))
            {
                if (statement.RefutedByFactIds.Concat(statement.RevealedFactIds).Concat(statement.TrustedFactIds).Any(id => file.FindFact(id) == null))
                {
                    issues.Add("Statement " + statement.Id + " refers to a missing fact.");
                }

                if (statement.IsLie != (statement.RefutedByFactIds.Count > 0))
                {
                    issues.Add("Statement " + statement.Id + " must be breakable exactly when it is a lie.");
                }

                if (statement.IsLie && string.IsNullOrEmpty(statement.RefutationText))
                {
                    issues.Add("Statement " + statement.Id + " does not explain its contradiction.");
                }

                if (statement.RevisedStatementId != null && file.FindStatement(statement.RevisedStatementId) == null)
                {
                    issues.Add("Statement " + statement.Id + " leads to a missing statement.");
                }
            }

            int principals = file.Characters.Count(c => c.CulpritRole == CulpritRole.Principal);
            if (principals != 1)
            {
                issues.Add("A case needs exactly one principal culprit.");
            }

            if (file.Characters.Count < 3 || file.Characters.Count > 5)
            {
                issues.Add("A case needs three to five people.");
            }

            if (file.FindCharacter(file.Truth.ReporterId) == null)
            {
                issues.Add("Nobody reported the crime.");
            }
        }

        private static void CheckTexts(CaseFile file, List<string> issues)
        {
            var texts = new List<string>
            {
                file.Title, file.Briefing, file.EmergencyCallTranscript, file.FirstResponderReport, file.Weather,
                file.Truth.MotiveText, file.Truth.MethodText, file.Truth.DeceptionText, file.Truth.Confession, file.Truth.Reconstruction
            };
            texts.AddRange(file.Facts.Select(f => f.Text));
            texts.AddRange(file.Truth.Timeline.Select(e => e.Text));
            foreach (EvidenceItem item in file.Evidence)
            {
                texts.Add(item.Name);
                texts.Add(item.Description);
                texts.Add(item.InspectionNote);
                texts.AddRange(item.Procedures.Select(p => p.Findings));
                texts.AddRange(item.Procedures.Select(p => p.Conclusion));
            }

            foreach (Character person in file.Characters)
            {
                texts.Add(person.Name);
                texts.Add(person.Relation);
                texts.Add(person.Occupation);
                texts.Add(person.Background);
                texts.Add(person.PoliceRecord);
                texts.AddRange(person.Statements.Select(s => s.Text));
                texts.AddRange(person.Statements.Select(s => s.Question));
            }

            foreach (string text in texts)
            {
                if (string.IsNullOrWhiteSpace(text))
                {
                    issues.Add("A text is missing.");
                }
                else if (text.IndexOf('{') >= 0 || text.IndexOf('}') >= 0)
                {
                    issues.Add("An unfilled placeholder is left in: " + text);
                }
                else if (text.Contains("  "))
                {
                    issues.Add("A gap is left in: " + text);
                }
            }
        }

        private static void CheckWhereabouts(CaseFile file, List<string> issues)
        {
            GameTime crime = file.Truth.CrimeTime;
            foreach (Character person in file.Characters)
            {
                List<Whereabouts> path = person.TrueWhereabouts;
                for (int i = 1; i < path.Count; i++)
                {
                    int available = path[i].Start - path[i - 1].End;
                    int needed = PlaceBank.TravelMinutes(path[i - 1].District, path[i].District);
                    if (available < needed)
                    {
                        issues.Add($"{person.Id} travels from {path[i - 1].PlaceId} to {path[i].PlaceId} in {available} minutes instead of {needed}.");
                    }
                }

                Whereabouts there = path.FirstOrDefault(w => w.Contains(crime));
                if (there == null)
                {
                    issues.Add(person.Id + " is nowhere at the time of the crime.");
                    continue;
                }

                bool atScene = there.PlaceId == CaseComposition.SceneId;
                if (atScene != (person.CulpritRole == CulpritRole.Principal))
                {
                    issues.Add(person.Id + (atScene ? " is innocent but at the scene." : " is the culprit but not at the scene."));
                }

                bool alibiHolds = person.Alibi.PlaceId == there.PlaceId;
                if (alibiHolds != person.Alibi.IsTrue)
                {
                    issues.Add(person.Id + " has an alibi that is marked wrongly.");
                }
            }
        }

        private static void CheckRecords(CaseFile file, List<string> issues)
        {
            foreach (EvidenceItem item in file.Evidence)
            {
                foreach (RecordEntry entry in item.Records)
                {
                    Character person = file.FindCharacter(entry.CharacterId);
                    bool present = entry.PlaceId.StartsWith(CaseComposition.RoadPrefix, StringComparison.Ordinal)
                        ? WasOnTheRoad(person, int.Parse(entry.PlaceId.Substring(CaseComposition.RoadPrefix.Length)), entry.Time)
                        : person.TrueWhereabouts.Any(w => w.PlaceId == entry.PlaceId && w.Contains(entry.Time));
                    if (present != entry.WasPresent)
                    {
                        issues.Add($"Record {item.Id} contradicts where {person.Id} was at {entry.Time}.");
                    }
                }
            }
        }

        /// <summary>A road camera in a district fits somebody who enters or leaves a place there around that time.</summary>
        private static bool WasOnTheRoad(Character person, int district, GameTime time)
        {
            return person.TrueWhereabouts.Any(w =>
                w.District == district && (Math.Abs(w.Start - time) <= 8 || Math.Abs(w.End - time) <= 8));
        }

        private static void CheckAnchors(CaseFile file, List<string> issues)
        {
            var used = new HashSet<string>();
            foreach (EvidenceItem item in file.Evidence.Where(e => !e.IsDelivered))
            {
                Location location = file.FindLocation(item.LocationId);
                if (location == null || !EnvironmentCatalog.IsSearchable(location.Environment))
                {
                    issues.Add("Evidence " + item.Id + " lies in a place that cannot be searched.");
                    continue;
                }

                if (item.Slot < 0 || item.Slot >= EnvironmentCatalog.Slots[item.Anchor])
                {
                    issues.Add("Evidence " + item.Id + " uses a spot that does not exist.");
                }

                if (!used.Add(item.LocationId + "/" + item.Anchor + "/" + item.Slot))
                {
                    issues.Add("Two items share the same spot in " + item.LocationId + ".");
                }

                if (!EvidenceModels.All.Contains(item.ModelId))
                {
                    issues.Add("Evidence " + item.Id + " uses the unknown model " + item.ModelId + ".");
                }

                if (EvidenceModels.IsSurfaceTrace(item.ModelId) && item.ModelId != EvidenceModels.BodyOutline && item.Discovery == DiscoveryMethod.NakedEye)
                {
                    issues.Add("Evidence " + item.Id + " is a trace that needs no tool.");
                }
            }
        }

        /// <summary>What the player reads before the first step must not say who did it or that something is staged.</summary>
        private static void CheckLeaks(CaseFile file, List<string> issues)
        {
            string opening = file.Title + "\n" + file.Briefing + "\n" + file.EmergencyCallTranscript + "\n" + file.FirstResponderReport
                             + "\n" + string.Join("\n", file.Characters.Select(c => c.Background + "\n" + c.PoliceRecord + "\n" + c.Relation));
            foreach (string secret in new[] { file.Truth.MotiveText, file.Truth.MethodText, file.Truth.DeceptionText, file.Truth.Confession })
            {
                if (opening.Contains(secret))
                {
                    issues.Add("The opening documents give away: " + secret);
                }
            }

            foreach (string word in new[] { "الجاني", "الفاعل", "مفتعل", "شريكه في الجريمة" })
            {
                if (opening.Contains(word))
                {
                    issues.Add("The opening documents use the word " + word + ".");
                }
            }
        }

        private static void CheckSolvability(CaseFile file, List<string> issues)
        {
            SolvabilitySolver full = SolvabilitySolver.Solve(file);
            CheckOutcome(file, full, "with everything found", issues);
            foreach (Character person in file.Characters)
            {
                foreach (Statement lie in person.Statements.Where(s => s.IsLie))
                {
                    if (full.HeardStatements.Contains(lie.Id) && !full.BrokenStatements.Contains(lie.Id))
                    {
                        issues.Add("The lie " + lie.Id + " by " + person.Id + " can never be broken.");
                    }
                }
            }

            if (issues.Count > 0)
            {
                return;
            }

            string[] fragile = file.Evidence.Where(e => e.IsVolatile).Select(e => e.Id).ToArray();
            CheckOutcome(file, SolvabilitySolver.Solve(file, fragile), "without the items the culprit may destroy", issues);
            foreach (EvidenceItem item in file.Evidence.Where(e => e.AllFacts.Any()))
            {
                if (issues.Count > 0)
                {
                    return;
                }

                CheckOutcome(file, SolvabilitySolver.Solve(file, item.Id), "without " + item.Id + " (" + item.Name + ")", issues);
            }
        }

        private static void CheckOutcome(CaseFile file, SolvabilitySolver solver, string condition, List<string> issues)
        {
            foreach (Character person in file.Characters)
            {
                GuiltAssessment guilt = solver.Judge(person.Id);
                switch (person.CulpritRole)
                {
                    case CulpritRole.Principal:
                        if (!guilt.ConvictedAsPrincipal)
                        {
                            issues.Add($"The culprit cannot be convicted {condition}: presence {guilt.Presence:0.00}, means {guilt.Means:0.00}, motive {guilt.Motive:0.00}.");
                        }

                        break;
                    case CulpritRole.Accomplice:
                        if (!guilt.ConvictedAsAccomplice)
                        {
                            issues.Add($"The accomplice cannot be convicted {condition}: link {guilt.Complicity:0.00}.");
                        }

                        break;
                    default:
                        if (guilt.Convicted)
                        {
                            issues.Add($"The innocent {person.Id} would be convicted {condition}.");
                        }

                        break;
                }
            }
        }
    }
}
