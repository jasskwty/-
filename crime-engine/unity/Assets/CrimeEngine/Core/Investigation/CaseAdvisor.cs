using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    /// <summary>A reminder of something still open.</summary>
    public sealed class Lead
    {
        public string Text { get; set; }

        /// <summary>The place, item or person it is about.</summary>
        public string SubjectId { get; set; }

        /// <summary>True when it goes beyond bookkeeping and nudges the player. The interface can hide these.</summary>
        public bool IsHint { get; set; }
    }

    /// <summary>
    /// The colleague who reads the file with fresh eyes. It only knows what the detective has already found.
    /// </summary>
    public sealed class CaseAdvisor
    {
        private readonly CaseContext _context;
        private readonly SceneDesk _scene;
        private readonly Laboratory _laboratory;
        private readonly ProsecutorOffice _prosecutor;

        internal CaseAdvisor(CaseContext context, SceneDesk scene, Laboratory laboratory, ProsecutorOffice prosecutor)
        {
            _context = context;
            _scene = scene;
            _laboratory = laboratory;
            _prosecutor = prosecutor;
        }

        public IReadOnlyList<Lead> Leads
        {
            get
            {
                var leads = new List<Lead>();
                AddPlaces(leads);
                AddLaboratory(leads);
                AddPeople(leads);
                AddProsecutor(leads);
                return leads;
            }
        }

        private void AddPlaces(List<Lead> leads)
        {
            foreach (LocationView place in _scene.Locations.Where(l => l.IsAccessible && EnvironmentCatalog.IsSearchable(l.Environment)))
            {
                if (!_scene.IsSearchComplete(place.Id))
                {
                    leads.Add(new Lead { Text = $"فحص {place.Name} لم يكتمل.", SubjectId = place.Id });
                }
            }

            List<EvidenceView> loose = _scene.Inventory.Where(e => !e.IsRecord && !e.IsCollected).ToList();
            if (loose.Count > 0)
            {
                leads.Add(new Lead { Text = $"لم يُحرّز بعد: {ArabicNumber.Join(loose.Select(e => e.Name))}.", SubjectId = loose[0].Id });
            }
        }

        private void AddLaboratory(List<Lead> leads)
        {
            List<EvidenceItem> untested = _laboratory.TestableEvidence
                .Where(id => _laboratory.OptionsFor(id).Any(o => o.State == LabTestState.Available))
                .Select(_context.File.FindEvidence)
                .ToList();
            if (untested.Count > 0)
            {
                leads.Add(new Lead { Text = $"فحوص متاحة لم تُطلب: {ArabicNumber.Join(untested.Take(4).Select(e => e.Name))}.", SubjectId = untested[0].Id });
            }

            foreach (LabReport report in _laboratory.Reports.Where(r => r.AwaitsReference))
            {
                leads.Add(new Lead { Text = $"{report.Title} ({report.EvidenceName}) ينتظر مادة للمقارنة.", SubjectId = report.EvidenceId });
            }
        }

        private void AddPeople(List<Lead> leads)
        {
            foreach (Character person in _context.File.Characters)
            {
                if (_context.MindOf(person.Id).Interviews == 0)
                {
                    leads.Add(new Lead { Text = $"لم تُسمع أقوال {person.Name} بعد.", SubjectId = person.Id });
                    continue;
                }

                bool open = person.Statements.Any(s =>
                    s.IsLie && _context.State.HeardStatements.Contains(s.Id) && !_context.State.BrokenStatements.Contains(s.Id)
                    && _context.Ledger.KnowsAny(s.RefutedByFactIds));
                if (open)
                {
                    leads.Add(new Lead { Text = $"في الملف ما لا يتفق مع أقوال {person.Name}.", SubjectId = person.Id, IsHint = true });
                }
            }
        }

        private void AddProsecutor(List<Lead> leads)
        {
            bool timeKnown = _context.Ledger.KnowsKind(FactKind.TimeEstablished);
            if (timeKnown && !_prosecutor.IsGranted(WarrantKind.SurveillanceFootage, null))
            {
                leads.Add(new Lead { Text = "وقت الواقعة صار محدداً. يمكن طلب تسجيلات الطريق." });
            }

            foreach (Character person in _context.File.Characters)
            {
                WarrantAssessment check = WarrantRules.Assess(_context.File, _context.Ledger, _context.Ledger, _context.State.HeardStatements,
                    WarrantKind.AlibiRecords, person.Id);
                if (check.Approved && !_prosecutor.IsGranted(WarrantKind.AlibiRecords, person.Id))
                {
                    leads.Add(new Lead { Text = $"إفادة {person.Name} قابلة للتحقق لدى جهة رسمية.", SubjectId = person.Id });
                }
            }
        }
    }
}
