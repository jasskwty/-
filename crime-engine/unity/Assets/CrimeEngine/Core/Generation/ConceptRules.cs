using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation
{
    /// <summary>Which crimes, places, motives, methods and tricks can go together.</summary>
    internal static class ConceptRules
    {
        public static IReadOnlyList<MotiveKind> Motives(CrimeCategory category, CrimeCategory? secondary)
        {
            if (secondary == CrimeCategory.Fraud)
            {
                return new[] { MotiveKind.CoverEmbezzlement };
            }

            if (secondary == CrimeCategory.Narcotics)
            {
                return new[] { MotiveKind.SilenceWitness };
            }

            switch (category)
            {
                case CrimeCategory.Homicide:
                    return new[]
                    {
                        MotiveKind.Inheritance, MotiveKind.Debt, MotiveKind.Revenge, MotiveKind.Blackmail,
                        MotiveKind.PartnershipDispute, MotiveKind.InsurancePayout
                    };
                case CrimeCategory.Assault:
                    return new[] { MotiveKind.Debt, MotiveKind.Revenge, MotiveKind.Blackmail, MotiveKind.PartnershipDispute };
                case CrimeCategory.Burglary:
                    return new[] { MotiveKind.Debt, MotiveKind.Greed, MotiveKind.InsurancePayout, MotiveKind.Revenge };
                case CrimeCategory.Narcotics:
                case CrimeCategory.Fraud:
                    return new[] { MotiveKind.Greed, MotiveKind.Debt };
                default:
                    throw new ArgumentOutOfRangeException(nameof(category));
            }
        }

        public static IReadOnlyList<MethodKind> Methods(CrimeCategory category, EnvironmentKind environment)
        {
            bool industrial = environment == EnvironmentKind.Warehouse;
            bool shop = environment == EnvironmentKind.JewelryStore;
            switch (category)
            {
                case CrimeCategory.Homicide:
                    return industrial
                        ? new[] { MethodKind.BluntForce, MethodKind.SharpForce, MethodKind.Firearm, MethodKind.Ligature }
                        : new[] { MethodKind.BluntForce, MethodKind.SharpForce, MethodKind.Poisoning, MethodKind.Firearm, MethodKind.Ligature };
                case CrimeCategory.Assault:
                    return new[] { MethodKind.BluntForce, MethodKind.SharpForce };
                case CrimeCategory.Burglary:
                    return shop || environment == EnvironmentKind.CorporateOffice
                        ? new[] { MethodKind.InsiderCode, MethodKind.DuplicateKey, MethodKind.ForcedEntry }
                        : new[] { MethodKind.DuplicateKey, MethodKind.ForcedEntry };
                case CrimeCategory.Narcotics:
                    return new[] { MethodKind.ConcealedCargo, MethodKind.PharmacyDiversion };
                case CrimeCategory.Fraud:
                    return new[] { MethodKind.ForgedContracts, MethodKind.ShellCompanies, MethodKind.InflatedInvoices };
                default:
                    throw new ArgumentOutOfRangeException(nameof(category));
            }
        }

        public static IReadOnlyList<DeceptionKind> Deceptions(CrimeCategory category, MethodKind method, ReporterMode reporter)
        {
            var options = new List<DeceptionKind> { DeceptionKind.WipedScene, DeceptionKind.PlantedEvidence };
            switch (category)
            {
                case CrimeCategory.Homicide:
                    options.Add(DeceptionKind.StagedBurglary);
                    options.Add(DeceptionKind.AlteredClock);
                    if (method == MethodKind.BluntForce)
                    {
                        options.Add(DeceptionKind.StagedAccident);
                    }

                    break;
                case CrimeCategory.Assault:
                    options.Add(DeceptionKind.StagedBurglary);
                    break;
                case CrimeCategory.Burglary:
                    if (method != MethodKind.ForcedEntry)
                    {
                        options.Add(DeceptionKind.StagedBurglary);
                    }

                    break;
                case CrimeCategory.Fraud:
                    options.Add(DeceptionKind.AlteredClock);
                    break;
            }

            if (reporter == ReporterMode.Culprit)
            {
                options.Add(DeceptionKind.FalseReport);
            }

            return options;
        }

        /// <summary>Roles that could be the culprit of this concept.</summary>
        public static List<RoleDefinition> CulpritRoles(CaseConcept concept)
        {
            bool person = SubjectIsPerson(concept.Category, concept.Environment);
            IEnumerable<RoleDefinition> roles = RoleCatalog.For(concept.Environment, person)
                .Where(r => r.Motives.Contains(concept.Motive));

            // Inside jobs and paperwork crimes need somebody who works there or holds a key.
            bool needsAccess = concept.Method == MethodKind.InsiderCode || concept.Method == MethodKind.DuplicateKey
                               || concept.Category == CrimeCategory.Narcotics || concept.Category == CrimeCategory.Fraud
                               || concept.Reporter == ReporterMode.Culprit;
            if (needsAccess)
            {
                roles = roles.Where(r => r.HasAccess);
            }

            if (concept.Reporter == ReporterMode.Culprit)
            {
                roles = roles.Where(r => r.CanReport);
            }

            return roles.ToList();
        }

        public static bool SubjectIsPerson(CrimeCategory category, EnvironmentKind environment)
        {
            switch (category)
            {
                case CrimeCategory.Homicide:
                case CrimeCategory.Assault:
                    return true;
                case CrimeCategory.Burglary:
                    return environment == EnvironmentKind.VillaStudy;
                default:
                    return false;
            }
        }

        /// <summary>
        /// Repairs any combination that cannot work, keeping as much of the original idea as possible. This is what
        /// makes it safe to accept a concept written by a language model.
        /// </summary>
        public static CaseConcept Normalize(CaseConcept source, DeterministicRandom random)
        {
            CaseConcept concept = source.Clone();
            concept.Difficulty = Math.Max(1, Math.Min(3, concept.Difficulty));
            concept.CulpritCount = Math.Max(1, Math.Min(2, concept.CulpritCount));
            int smallestCast = concept.CulpritCount == 2 ? 4 : 3;
            concept.CastSize = Math.Max(smallestCast, Math.Min(5, concept.CastSize));

            bool canCombine = concept.Category == CrimeCategory.Homicide || concept.Category == CrimeCategory.Assault || concept.Category == CrimeCategory.Burglary;
            bool validPair = concept.Secondary == CrimeCategory.Fraud
                             || (concept.Secondary == CrimeCategory.Narcotics && concept.Category != CrimeCategory.Burglary);
            if (!canCombine || !validPair)
            {
                concept.Secondary = null;
            }

            if (concept.Secondary != null)
            {
                // A second crime needs a business around it.
                concept.Environment = PickIfMissing(
                    concept.Environment,
                    concept.Secondary == CrimeCategory.Narcotics
                        ? new[] { EnvironmentKind.Warehouse }
                        : new[] { EnvironmentKind.CorporateOffice, EnvironmentKind.Warehouse, EnvironmentKind.JewelryStore }
                            .Where(e => PlaceBank.CrimeEnvironments(concept.Category).Contains(e)).ToArray(),
                    random);
            }

            concept.Environment = PickIfMissing(concept.Environment, PlaceBank.CrimeEnvironments(concept.Category), random);
            concept.Method = PickIfMissing(concept.Method, Methods(concept.Category, concept.Environment), random);
            concept.Motive = PickIfMissing(concept.Motive, Motives(concept.Category, concept.Secondary), random);

            if (CulpritRoles(concept).Count == 0)
            {
                IReadOnlyList<MotiveKind> workable = Motives(concept.Category, concept.Secondary)
                    .Where(m => CulpritRoles(With(concept, m, concept.Reporter)).Count > 0).ToList();
                if (workable.Count == 0)
                {
                    concept.Reporter = ReporterMode.Witness;
                    workable = Motives(concept.Category, concept.Secondary)
                        .Where(m => CulpritRoles(With(concept, m, ReporterMode.Witness)).Count > 0).ToList();
                }

                if (workable.Count == 0)
                {
                    throw new GenerationException("No role can carry out " + concept.Category + " at " + concept.Environment + ".");
                }

                concept.Motive = random.Pick(workable);
            }

            concept.Deception = PickIfMissing(concept.Deception, Deceptions(concept.Category, concept.Method, concept.Reporter), random);
            return concept;
        }

        private static CaseConcept With(CaseConcept concept, MotiveKind motive, ReporterMode reporter)
        {
            CaseConcept copy = concept.Clone();
            copy.Motive = motive;
            copy.Reporter = reporter;
            return copy;
        }

        private static T PickIfMissing<T>(T current, IReadOnlyList<T> allowed, DeterministicRandom random)
        {
            return allowed.Contains(current) ? current : random.Pick(allowed);
        }
    }
}
