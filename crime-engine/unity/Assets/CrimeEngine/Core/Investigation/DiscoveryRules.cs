using System;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    /// <summary>What the player is doing right now in front of one item.</summary>
    public struct DiscoveryProbe
    {
        public ToolKind Tool;

        /// <summary>Metres between the eye and the item.</summary>
        public float Distance;

        /// <summary>Degrees between the view direction and the item.</summary>
        public float ViewAngle;

        /// <summary>
        /// Degrees between the light and the surface the item lies on. A lamp held flat along the floor gives a small
        /// value, and only then do faint prints throw a shadow.
        /// </summary>
        public float LightAngle;

        /// <summary>Nothing blocks the line between the eye and the item.</summary>
        public bool HasLineOfSight;

        /// <summary>The furniture around the item has been opened or moved aside.</summary>
        public bool IsUncovered;
    }

    /// <summary>
    /// Decides whether a hidden item can be noticed. It is pure arithmetic, so the rules can be tested without a scene
    /// and the scene cannot cheat.
    /// </summary>
    public static class DiscoveryRules
    {
        /// <summary>Seconds of steady attention for an item to be noticed at the best distance.</summary>
        public static float DwellSeconds(DiscoveryMethod method)
        {
            switch (method)
            {
                case DiscoveryMethod.NakedEye: return 0.35f;
                case DiscoveryMethod.ObliqueAngle: return 0.9f;
                case DiscoveryMethod.UvLight: return 1.1f;
                case DiscoveryMethod.Magnifier: return 1.3f;
                case DiscoveryMethod.FingerprintPowder: return 1.6f;
                case DiscoveryMethod.Delivered: return 0f;
                default: throw new ArgumentOutOfRangeException(nameof(method));
            }
        }

        public static float MaxDistance(DiscoveryMethod method)
        {
            switch (method)
            {
                case DiscoveryMethod.NakedEye: return 3.2f;
                case DiscoveryMethod.ObliqueAngle: return 1.7f;
                case DiscoveryMethod.UvLight: return 1.9f;
                case DiscoveryMethod.Magnifier: return 0.9f;
                case DiscoveryMethod.FingerprintPowder: return 1.1f;
                case DiscoveryMethod.Delivered: return 0f;
                default: throw new ArgumentOutOfRangeException(nameof(method));
            }
        }

        /// <summary>The tool that reveals items of this kind. None means looking is enough.</summary>
        public static ToolKind RequiredTool(DiscoveryMethod method)
        {
            switch (method)
            {
                case DiscoveryMethod.UvLight: return ToolKind.UvLight;
                case DiscoveryMethod.Magnifier: return ToolKind.Magnifier;
                case DiscoveryMethod.FingerprintPowder: return ToolKind.FingerprintPowder;
                default: return ToolKind.None;
            }
        }

        /// <summary>
        /// How fast attention builds up, from 0 (nothing to see from here) to 1 (ideal position). Multiply by the
        /// frame time and divide by <see cref="DwellSeconds"/> to accumulate progress.
        /// </summary>
        public static float Visibility(DiscoveryMethod method, AnchorKind anchor, DiscoveryProbe probe)
        {
            if (method == DiscoveryMethod.Delivered || !probe.HasLineOfSight)
            {
                return 0f;
            }

            if (NeedsUncovering(anchor) && !probe.IsUncovered)
            {
                return 0f;
            }

            ToolKind required = RequiredTool(method);
            if (required != ToolKind.None && probe.Tool != required)
            {
                return 0f;
            }

            float reach = MaxDistance(method);
            if (probe.Distance > reach || probe.ViewAngle > 32f)
            {
                return 0f;
            }

            float closeness = 1f - Math.Max(0f, probe.Distance - reach * 0.45f) / (reach * 0.55f);
            float focus = 1f - Math.Max(0f, probe.ViewAngle - 9f) / 23f;
            float visibility = Clamp01(closeness) * Clamp01(focus);

            if (method == DiscoveryMethod.ObliqueAngle)
            {
                visibility *= ObliqueFactor(probe);
            }

            return visibility;
        }

        /// <summary>Spots that show nothing until they are opened, lifted or moved.</summary>
        public static bool NeedsUncovering(AnchorKind anchor)
        {
            return anchor == AnchorKind.Drawer || anchor == AnchorKind.Cabinet || anchor == AnchorKind.UnderRug || anchor == AnchorKind.Safe;
        }

        /// <summary>
        /// A lamp at a low angle makes the item stand out. Without a lamp it can still be found, but only from close by
        /// and with more patience.
        /// </summary>
        private static float ObliqueFactor(DiscoveryProbe probe)
        {
            if (probe.Tool != ToolKind.Flashlight && probe.Tool != ToolKind.UvLight)
            {
                return probe.Distance < 1.1f ? 0.35f : 0f;
            }

            if (probe.LightAngle <= 32f)
            {
                return 1f;
            }

            return Math.Max(0.35f, 1f - (probe.LightAngle - 32f) / 40f);
        }

        private static float Clamp01(float value)
        {
            return value < 0f ? 0f : value > 1f ? 1f : value;
        }
    }
}
