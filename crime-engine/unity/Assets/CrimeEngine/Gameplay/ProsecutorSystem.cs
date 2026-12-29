using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using CrimeEngine.Audio;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using CrimeEngine.Services;
using UnityEngine;

namespace CrimeEngine.Gameplay
{
    /// <summary>
    /// The desk where requests are handed in. The language model may read the reasoning, but the weight of the evidence is
    /// counted by the core, and no wording replaces it.
    /// </summary>
    public sealed class ProsecutorSystem : MonoBehaviour
    {
        /// <summary>Somebody or something a request can be about.</summary>
        public struct Target
        {
            public string Id;
            public string Name;
        }

        private CaseGeneratorManager _cases;
        private InvestigationSession _session;
        private SoundPlayer _sound;

        /// <summary>A decision has been signed.</summary>
        public event Action<WarrantDecision> Decided;

        /// <summary>A request is on the desk.</summary>
        public bool IsReviewing { get; private set; }

        public void Initialize(CaseGeneratorManager cases, SoundPlayer sound)
        {
            _cases = cases;
            _sound = sound;
        }

        public void Attach(InvestigationSession session)
        {
            _session = session;
            IsReviewing = false;
        }

        /// <summary>Who or what a request of this kind can name.</summary>
        public IReadOnlyList<Target> TargetsFor(WarrantKind kind)
        {
            switch (kind)
            {
                case WarrantKind.SurveillanceFootage:
                    return new[] { new Target { Id = null, Name = _session.Scene.Find(KnownPlaces.CrimeScene).Name } };
                case WarrantKind.SearchStorage:
                    return _session.Scene.Locations
                        .Where(place => place.Environment == EnvironmentKind.StorageUnit && !place.IsAccessible)
                        .Select(place => new Target { Id = place.Id, Name = place.Name })
                        .ToList();
                default:
                    return _session.People.All.Select(file => new Target { Id = file.Person.Id, Name = file.Person.Name }).ToList();
            }
        }

        /// <summary>Hands in a request and returns the decision, or null when the case ended meanwhile.</summary>
        public async Task<WarrantDecision> SubmitAsync(WarrantRequest request, CancellationToken token)
        {
            if (IsReviewing || _session.IsClosed)
            {
                return null;
            }

            IsReviewing = true;
            try
            {
                await _cases.Ai.ReviewAsync(_session, request, token);
                token.ThrowIfCancellationRequested();
                WarrantDecision decision = _session.Prosecutor.Request(request);
                if (decision != null)
                {
                    _sound.Play(decision.Approved ? SoundId.StampApprove : SoundId.StampReject);
                    Decided?.Invoke(decision);
                }

                return decision;
            }
            finally
            {
                IsReviewing = false;
            }
        }
    }
}
