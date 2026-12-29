using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    /// <summary>Places, travel, and everything done to an item between noticing it and sealing it in a bag.</summary>
    public sealed class SceneDesk
    {
        /// <summary>What an item is worth in court when nobody photographed it where it lay.</summary>
        internal const double UnphotographedAdmissibility = 0.7;

        private readonly CaseContext _context;
        private readonly CaseClock _clock;

        internal SceneDesk(CaseContext context, CaseClock clock)
        {
            _context = context;
            _clock = clock;
        }

        public LocationView Current => Describe(_context.File.FindLocation(_context.State.CurrentLocationId));

        /// <summary>Every place the detective knows about, open or not.</summary>
        public IReadOnlyList<LocationView> Locations => _context.File.Locations.Where(IsKnown).Select(Describe).ToList();

        public LocationView Find(string locationId)
        {
            Location location = _context.File.FindLocation(locationId);
            return location == null || !IsKnown(location) ? null : Describe(location);
        }

        public ActionResult TravelTo(string locationId)
        {
            _context.RequireOpenCase();
            Location location = _context.File.FindLocation(locationId);
            if (location == null || !IsKnown(location))
            {
                return ActionResult.Refused("هذا المكان غير معروف بعد.");
            }

            if (location.Id == _context.State.CurrentLocationId)
            {
                return ActionResult.Done();
            }

            LocationView view = Describe(location);
            if (!view.IsAccessible)
            {
                return ActionResult.Refused(view.LockReason);
            }

            _clock.Advance(view.TravelMinutes);
            if (!_context.IsClosed)
            {
                _context.State.CurrentLocationId = location.Id;
                _context.Log("الوصول إلى " + location.Name + ".");
            }

            return ActionResult.Done();
        }

        /// <summary>
        /// Where to put the objects of a place. It says nothing about what they mean, and gives a name only through
        /// <see cref="Find"/> once the item has been noticed.
        /// </summary>
        public IReadOnlyList<EvidencePlacement> Placements(string locationId)
        {
            return _context.File.Evidence
                .Where(e => !e.IsDelivered && e.LocationId == locationId && !IsDestroyed(e.Id))
                .Select(e =>
                {
                    _context.State.Evidence.TryGetValue(e.Id, out EvidenceProgress progress);
                    return new EvidencePlacement
                    {
                        EvidenceId = e.Id,
                        ModelId = e.ModelId,
                        Anchor = e.Anchor,
                        Slot = e.Slot,
                        Layer = e.Layer,
                        Discovery = e.Discovery,
                        IsDiscovered = progress != null && progress.Discovered,
                        IsCollected = progress != null && progress.Collected,
                        VariationSeed = e.VariationSeed
                    };
                })
                .ToList();
        }

        /// <summary>True when nothing is left to find in a place. The music uses it to come to rest.</summary>
        public bool IsSearchComplete(string locationId)
        {
            return _context.File.Evidence.All(e =>
                e.IsDelivered || e.LocationId != locationId || IsDestroyed(e.Id) || _context.IsDiscovered(e.Id));
        }

        /// <summary>Everything found so far, newest first.</summary>
        public IReadOnlyList<EvidenceView> Inventory => _context.File.Evidence
            .Where(e => _context.IsDiscovered(e.Id) && !IsDestroyed(e.Id))
            .OrderByDescending(e => _context.State.Evidence[e.Id].DiscoveredAt.Minutes)
            .Select(Describe)
            .ToList();

        public EvidenceView FindEvidence(string evidenceId)
        {
            EvidenceItem item = _context.File.FindEvidence(evidenceId);
            return item == null || !_context.IsDiscovered(evidenceId) ? null : Describe(item);
        }

        /// <summary>Reports that the player noticed an item. The scene calls it once the dwell time is reached.</summary>
        public ActionResult Discover(string evidenceId)
        {
            _context.RequireOpenCase();
            EvidenceItem item = RequireHere(evidenceId);
            EvidenceProgress progress = _context.ProgressOf(evidenceId);
            if (progress.Discovered)
            {
                return ActionResult.Done();
            }

            progress.Discovered = true;
            progress.DiscoveredAt = _context.State.Now;
            _context.KnowledgeChanged();
            _context.Raise(InvestigationEventKind.EvidenceDiscovered, item.Name, item.Description, item.Id);
            return ActionResult.Done(item.Name);
        }

        public ActionResult Photograph(string evidenceId)
        {
            _context.RequireOpenCase();
            RequireHere(evidenceId);
            EvidenceProgress progress = RequireDiscovered(evidenceId);
            if (progress.Collected)
            {
                return ActionResult.Refused("رُفع الدليل من مكانه. لم تعد للصورة قيمة إجرائية.");
            }

            if (progress.Photographed)
            {
                return ActionResult.Done("الصورة محفوظة في الملف.");
            }

            progress.Photographed = true;
            return ActionResult.Done("وُثّق الدليل في مكانه.");
        }

        /// <summary>A close look in the hand. What it plainly shows becomes known.</summary>
        public EvidenceView Examine(string evidenceId)
        {
            _context.RequireOpenCase();
            EvidenceItem item = _context.File.FindEvidence(evidenceId) ?? throw new ArgumentException("Unknown evidence " + evidenceId + ".");
            EvidenceProgress progress = RequireDiscovered(evidenceId);
            if (!progress.Examined)
            {
                progress.Examined = true;
                _context.KnowledgeChanged();
                RevealPlaces(item);
            }

            return Describe(item);
        }

        public ActionResult Collect(string evidenceId)
        {
            _context.RequireOpenCase();
            EvidenceItem item = RequireHere(evidenceId);
            EvidenceProgress progress = RequireDiscovered(evidenceId);
            if (progress.Collected)
            {
                return ActionResult.Done();
            }

            progress.Collected = true;
            progress.CollectedAt = _context.State.Now;
            progress.SealNumber = _context.NextSerial("ح");
            string message;
            if (progress.Photographed)
            {
                message = "حُرّز الدليل برقم " + progress.SealNumber + ".";
            }
            else
            {
                progress.Admissibility = Math.Min(progress.Admissibility, UnphotographedAdmissibility);
                _context.State.ProceduralViolations++;
                message = "حُرّز الدليل قبل تصويره في مكانه. ستسأل النيابة عن ذلك.";
            }

            _context.KnowledgeChanged();
            _context.Log($"تحريز: {item.Name} ({progress.SealNumber}).");
            _context.Raise(InvestigationEventKind.EvidenceCollected, item.Name, message, item.Id);
            _context.ReceiveMaterial();
            return ActionResult.Done(message);
        }

        /// <summary>Tells the player about places that something just learned points to.</summary>
        internal void RevealPlaces(EvidenceItem source)
        {
            foreach (Location location in _context.File.Locations.Where(l => l.RevealedByFactId != null))
            {
                bool pointsThere = source.AllFacts.Any(f => f.FactId == location.RevealedByFactId);
                if (pointsThere && _context.Ledger.Knows(location.RevealedByFactId))
                {
                    _context.Raise(InvestigationEventKind.LocationRevealed, "مكان جديد في الملف",
                        location.Name + "، " + location.Address + ".", location.Id);
                }
            }
        }

        internal EvidenceView Describe(EvidenceItem item)
        {
            _context.State.Evidence.TryGetValue(item.Id, out EvidenceProgress progress);
            Location location = item.IsDelivered ? null : _context.File.FindLocation(item.LocationId);
            var view = new EvidenceView
            {
                Id = item.Id,
                ModelId = item.ModelId,
                Name = item.Name,
                Description = item.Description,
                InspectionNote = progress != null && progress.Examined ? item.InspectionNote : null,
                Nature = item.Nature,
                NatureLabel = Labels.Of(item.Nature),
                Discovery = item.Discovery,
                LocationId = item.LocationId,
                LocationName = location?.Name,
                IsRecord = item.IsDelivered,
                VariationSeed = item.VariationSeed,
                Admissibility = 100
            };
            if (progress == null)
            {
                return view;
            }

            view.DiscoveredAt = progress.DiscoveredAt;
            view.IsPhotographed = progress.Photographed;
            view.IsExamined = progress.Examined;
            view.IsCollected = progress.Collected;
            view.SealNumber = progress.SealNumber;
            view.Admissibility = (int)Math.Round(progress.Admissibility * 100);
            view.Findings = _context.Ledger.Supports
                .Where(s => s.SourceId == item.Id)
                .GroupBy(s => s.Fact.Id)
                .Select(g => g.OrderByDescending(s => s.Strength).First())
                .OrderByDescending(s => s.Strength)
                .Select(s => new Finding { Text = s.Fact.Text, Kind = s.Fact.Kind, Strength = (int)Math.Round(s.Strength * 100), PersonId = s.Fact.SubjectId })
                .ToList();
            return view;
        }

        private LocationView Describe(Location location)
        {
            Location current = _context.File.FindLocation(_context.State.CurrentLocationId);
            string reason = LockReason(location);
            return new LocationView
            {
                Id = location.Id,
                Name = location.Name,
                Address = location.Address,
                Environment = location.Environment,
                IsCrimeScene = location.IsCrimeScene,
                IsAccessible = reason == null,
                LockReason = reason,
                TravelMinutes = location.Id == current.Id ? 0 : TravelMinutes(current, location),
                OwnerId = location.OwnerId,
                VariationSeed = location.VariationSeed
            };
        }

        /// <summary>Rooms of the justice complex are a corridor apart, not a drive.</summary>
        private static int TravelMinutes(Location from, Location to)
        {
            bool bothInside = !EnvironmentCatalog.IsSearchable(from.Environment) && !EnvironmentCatalog.IsSearchable(to.Environment);
            return bothInside ? 3 : PlaceBank.TravelMinutes(from.District, to.District);
        }

        private string LockReason(Location location)
        {
            if (location.RequiredWarrant == null || _context.State.UnlockedLocations.Contains(location.Id))
            {
                return null;
            }

            return location.RequiredWarrant == WarrantKind.SearchStorage
                ? "لا دخول إلى هذه الوحدة إلا بمذكرة تفتيش من النيابة العامة."
                : "لا دخول إلى مسكن إلا بمذكرة تفتيش من النيابة العامة.";
        }

        private bool IsKnown(Location location)
        {
            return location.RevealedByFactId == null
                   || _context.State.UnlockedLocations.Contains(location.Id)
                   || _context.Ledger.Knows(location.RevealedByFactId);
        }

        private bool IsDestroyed(string evidenceId)
        {
            return _context.State.Evidence.TryGetValue(evidenceId, out EvidenceProgress progress) && progress.Destroyed;
        }

        private EvidenceItem RequireHere(string evidenceId)
        {
            EvidenceItem item = _context.File.FindEvidence(evidenceId);
            if (item == null || item.IsDelivered || item.LocationId != _context.State.CurrentLocationId || IsDestroyed(evidenceId))
            {
                throw new InvalidOperationException("Evidence " + evidenceId + " is not in this place.");
            }

            return item;
        }

        private EvidenceProgress RequireDiscovered(string evidenceId)
        {
            if (!_context.IsDiscovered(evidenceId))
            {
                throw new InvalidOperationException("Evidence " + evidenceId + " has not been found yet.");
            }

            return _context.State.Evidence[evidenceId];
        }
    }
}
