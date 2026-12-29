using UnityEngine;

namespace CrimeEngine.Characters
{
    /// <summary>Bends an arm or a leg so that its end reaches a point.</summary>
    public static class TwoBoneIk
    {
        private const float Margin = 0.001f;

        /// <param name="limb">The bones to bend.</param>
        /// <param name="target">Where the hand or foot should be.</param>
        /// <param name="bendToward">Direction in which the elbow or knee should point.</param>
        /// <param name="weight">0 keeps the animated pose, 1 reaches the target.</param>
        public static void Reach(Limb limb, Vector3 target, Vector3 bendToward, float weight)
        {
            if (weight <= 0f)
            {
                return;
            }

            Quaternion upperBefore = limb.Upper.rotation;
            Quaternion lowerBefore = limb.Lower.rotation;
            Quaternion endBefore = limb.End.rotation;

            Vector3 start = limb.Upper.position;
            float upperLength = Vector3.Distance(start, limb.Lower.position);
            float lowerLength = Vector3.Distance(limb.Lower.position, limb.End.position);
            Vector3 toTarget = target - start;
            float distance = Mathf.Clamp(toTarget.magnitude, Mathf.Abs(upperLength - lowerLength) + Margin, upperLength + lowerLength - Margin);
            if (toTarget.sqrMagnitude < Margin * Margin)
            {
                return;
            }

            Vector3 direction = toTarget.normalized;
            Vector3 bend = Vector3.ProjectOnPlane(bendToward, direction);
            if (bend.sqrMagnitude < Margin * Margin)
            {
                bend = Vector3.ProjectOnPlane(limb.Lower.position - start, direction);
            }

            // The joint lies on a circle around the line to the target. The law of cosines gives its place.
            float along = (upperLength * upperLength + distance * distance - lowerLength * lowerLength) / (2f * distance);
            float aside = Mathf.Sqrt(Mathf.Max(0f, upperLength * upperLength - along * along));
            Vector3 joint = start + direction * along + bend.normalized * aside;
            Vector3 end = start + direction * distance;

            limb.Upper.rotation = Quaternion.FromToRotation(limb.Lower.position - start, joint - start) * limb.Upper.rotation;
            limb.Lower.rotation = Quaternion.FromToRotation(limb.End.position - limb.Lower.position, end - limb.Lower.position) * limb.Lower.rotation;
            limb.End.rotation = endBefore;
            if (weight >= 1f)
            {
                return;
            }

            Quaternion upperAfter = limb.Upper.rotation;
            Quaternion lowerAfter = limb.Lower.rotation;
            limb.Upper.rotation = Quaternion.Slerp(upperBefore, upperAfter, weight);
            limb.Lower.rotation = Quaternion.Slerp(lowerBefore, lowerAfter, weight);
            limb.End.rotation = endBefore;
        }
    }
}
