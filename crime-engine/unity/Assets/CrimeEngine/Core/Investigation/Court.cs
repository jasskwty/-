using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    /// <summary>
    /// Ends the case. The court only sees what the detective put in the indictment, and it judges by the same elements
    /// for everybody: presence, means and motive.
    /// </summary>
    public sealed class Court
    {
        private const int IdentityPoints = 40;
        private const int MotivePoints = 12;
        private const int MethodPoints = 12;
        private const int StrengthPoints = 16;
        private const int HelperPoints = 8;
        private const int ProcedurePoints = 12;

        private readonly CaseContext _context;

        internal Court(CaseContext context)
        {
            _context = context;
        }

        /// <summary>The final report, or null while the case is open.</summary>
        public VerdictReport Verdict => _context.State.Verdict;

        /// <summary>Motives the player can put in the indictment for this category of crime.</summary>
        public IReadOnlyList<MotiveKind> Motives => (MotiveKind[])Enum.GetValues(typeof(MotiveKind));

        public IReadOnlyList<MethodKind> Methods
        {
            get
            {
                switch (_context.File.Category)
                {
                    case CrimeCategory.Homicide:
                    case CrimeCategory.Assault:
                        return new[] { MethodKind.BluntForce, MethodKind.SharpForce, MethodKind.Poisoning, MethodKind.Firearm, MethodKind.Ligature };
                    case CrimeCategory.Burglary:
                        return new[] { MethodKind.InsiderCode, MethodKind.DuplicateKey, MethodKind.ForcedEntry };
                    case CrimeCategory.Narcotics:
                        return new[] { MethodKind.ConcealedCargo, MethodKind.PharmacyDiversion };
                    default:
                        return new[] { MethodKind.ForgedContracts, MethodKind.ShellCompanies, MethodKind.InflatedInvoices };
                }
            }
        }

        /// <summary>Files the charges. This closes the case.</summary>
        public VerdictReport Indict(Indictment indictment)
        {
            _context.RequireOpenCase();
            if (indictment == null || indictment.AccusedIds.Count == 0)
            {
                throw new ArgumentException("An indictment needs at least one accused person.");
            }

            var attached = new HashSet<string>(indictment.EvidenceIds);
            FactLedger ledger = _context.Ledger.Restrict(attached);
            var report = new VerdictReport();
            foreach (string id in indictment.AccusedIds.Distinct())
            {
                report.Accused.Add(Judge(ledger, _context.File.FindCharacter(id) ?? throw new ArgumentException("Unknown person " + id + ".")));
            }

            Character principal = _context.File.Principal;
            AccusedVerdict main = report.Accused.FirstOrDefault(a => a.CharacterId == principal.Id);
            bool wrongConviction = report.Accused.Any(a => a.Convicted && !a.IsActuallyGuilty);
            int culprits = _context.File.Culprits.Count();
            int caught = report.Accused.Count(a => a.Convicted && a.IsActuallyGuilty);

            if (main != null && main.Convicted && !wrongConviction)
            {
                report.Outcome = caught == culprits ? VerdictOutcome.FullConviction : VerdictOutcome.PartialConviction;
            }
            else if (wrongConviction)
            {
                report.Outcome = VerdictOutcome.WrongPerson;
            }
            else
            {
                report.Outcome = caught > 0 ? VerdictOutcome.PartialConviction : VerdictOutcome.Acquittal;
            }

            report.MotiveCorrect = indictment.Motive == _context.File.Truth.Motive;
            report.MethodCorrect = indictment.Method == _context.File.Truth.Method;
            Score(report, main, wrongConviction, culprits, caught);
            Close(report);
            return report;
        }

        /// <summary>The deadline passed. The file goes to the archive without an accused.</summary>
        internal void Expire()
        {
            var report = new VerdictReport { Outcome = VerdictOutcome.Expired, Score = 0, Rank = Rank(0) };
            report.ScoreLines.Add("انتهت المهلة قبل تقديم لائحة اتهام: 0");
            Close(report);
        }

        private AccusedVerdict Judge(FactLedger ledger, Character person)
        {
            GuiltAssessment guilt = VerdictRules.Assess(ledger, person.Id);
            var verdict = new AccusedVerdict
            {
                CharacterId = person.Id,
                Name = person.Name,
                Convicted = guilt.Convicted,
                IsActuallyGuilty = person.IsCulprit,
                PresenceStrength = (int)Math.Round(guilt.Presence * 100),
                MeansStrength = (int)Math.Round(guilt.Means * 100),
                MotiveStrength = (int)Math.Round(guilt.Motive * 100)
            };

            if (guilt.ConvictedAsPrincipal)
            {
                verdict.Reasoning = $"اطمأنت المحكمة إلى ثبوت الوجود في الموقع والصلة بوسيلة التنفيذ وقيام الدافع، وقضت بإدانة {person.Name}.";
                return verdict;
            }

            if (guilt.ConvictedAsAccomplice)
            {
                verdict.Reasoning = $"ثبت للمحكمة أن {person.Name} {person.G("قدّم", "قدّمت")} المساعدة مع العلم بالقصد، وقضت بالإدانة عن الاشتراك.";
                return verdict;
            }

            var gaps = new List<string>();
            if (guilt.Presence < VerdictRules.ElementThreshold)
            {
                gaps.Add("الوجود في الموقع وقت الواقعة لم يثبت يقيناً");
            }

            if (guilt.Means < VerdictRules.ElementThreshold)
            {
                gaps.Add("الصلة بوسيلة التنفيذ ناقصة");
            }

            if (guilt.Motive < VerdictRules.MotiveThreshold)
            {
                gaps.Add("الدافع لم يُدعم بدليل");
            }

            verdict.Reasoning = $"قضت المحكمة ببراءة {person.Name}: {string.Join("، و", gaps)}. والشك يُفسَّر لمصلحة المتهم.";
            return verdict;
        }

        private void Score(VerdictReport report, AccusedVerdict main, bool wrongConviction, int culprits, int caught)
        {
            int total = 0;
            void Add(string label, int points)
            {
                total += points;
                report.ScoreLines.Add(label + ": " + (points > 0 ? "+" : string.Empty) + points);
            }

            bool convicted = main != null && main.Convicted;
            Add(convicted ? "إدانة الفاعل الأصلي" : main != null ? "الفاعل الحقيقي متهم، والأدلة لم تكفِ" : "الفاعل الحقيقي خارج لائحة الاتهام",
                convicted ? IdentityPoints : main != null ? IdentityPoints / 4 : 0);
            Add("تحديد الدافع", main != null && report.MotiveCorrect ? MotivePoints : 0);
            Add("تحديد وسيلة التنفيذ", main != null && report.MethodCorrect ? MethodPoints : 0);
            if (main != null)
            {
                double strength = (main.PresenceStrength + main.MeansStrength + main.MotiveStrength) / 300.0;
                Add("قوة الأدلة أمام المحكمة", (int)Math.Round(StrengthPoints * strength));
            }

            if (culprits > 1)
            {
                Add("إدانة الشريك", caught == culprits ? HelperPoints : 0);
            }
            else
            {
                Add("لا شريك في القضية، ولم يُتهم أحد ظلماً", convicted && report.Accused.Count == 1 ? HelperPoints : 0);
            }

            int violations = _context.State.ProceduralViolations;
            int wrong = _context.State.WrongAccusations;
            Add("سلامة الإجراءات", Math.Max(0, ProcedurePoints - violations * 3 - wrong * 2));
            if (wrongConviction)
            {
                Add("إدانة بريء", -40);
            }

            report.Score = Math.Max(0, Math.Min(100, total));
            report.Rank = Rank(report.Score);
        }

        private void Close(VerdictReport report)
        {
            CaseFile file = _context.File;
            report.Headline = Headline(report.Outcome);
            report.JudgmentText = Judgment(report);
            report.Reconstruction = file.Truth.Reconstruction;
            var calendar = new CaseCalendar(file.CrimeDate);
            report.Timeline = file.Truth.Timeline
                .Select(e => new ReconstructionStep { Clock = calendar.Date(e.Time) + "، " + CaseCalendar.Clock(e.Time), Text = e.Text })
                .ToList();
            _context.State.Verdict = report;
            _context.Log("أُغلق الملف: " + report.Headline + ".");
            _context.Raise(InvestigationEventKind.CaseClosed, report.Headline, report.JudgmentText);
        }

        private static string Headline(VerdictOutcome outcome)
        {
            switch (outcome)
            {
                case VerdictOutcome.FullConviction: return "إدانة كاملة";
                case VerdictOutcome.PartialConviction: return "إدانة جزئية";
                case VerdictOutcome.Acquittal: return "براءة لعدم كفاية الأدلة";
                case VerdictOutcome.WrongPerson: return "أُدين شخص بريء";
                case VerdictOutcome.Expired: return "انتهت المهلة";
                default: throw new ArgumentOutOfRangeException(nameof(outcome));
            }
        }

        private string Judgment(VerdictReport report)
        {
            if (report.Outcome == VerdictOutcome.Expired)
            {
                return "انتهت المهلة المحددة لتقديم الملف. قُيدت القضية ضد مجهول.";
            }

            string text = "باسم العدالة، وبعد الاطلاع على ملف القضية رقم " + _context.File.CaseNumber + " وسماع المرافعة:\n"
                          + string.Join("\n", report.Accused.Select(a => "• " + a.Reasoning));
            switch (report.Outcome)
            {
                case VerdictOutcome.PartialConviction:
                    return text + "\nبقي طرف في هذه القضية لم يصل إليه الملف.";
                case VerdictOutcome.WrongPerson:
                    return text + "\nبعد أشهر، سيُعاد فتح هذا الملف.";
                case VerdictOutcome.Acquittal:
                    return text + "\nأُعيد الملف إلى المباحث.";
                default:
                    return text;
            }
        }

        private static string Rank(int score)
        {
            if (score >= 92)
            {
                return "محقق استثنائي";
            }

            if (score >= 78)
            {
                return "كبير المحققين";
            }

            if (score >= 60)
            {
                return "محقق أول";
            }

            return score >= 35 ? "محقق" : "محقق تحت التدريب";
        }
    }
}
