using System;
using UnityEngine;

namespace CrimeEngine.Characters
{
    public enum BodyClip
    {
        StandIdle,
        Walk,
        Run,
        CrouchIdle,
        CrouchWalk,

        /// <summary>Upright on a chair, hands in the lap.</summary>
        SitIdle,

        /// <summary>Leaning over the table on both forearms.</summary>
        SitForward,

        /// <summary>Leaning back with crossed arms.</summary>
        SitBack,

        /// <summary>Collapsed over the table.</summary>
        SitSlump,

        /// <summary>Signing a statement.</summary>
        SitWrite
    }

    /// <summary>The base movements of one body type, filled in by the project builder.</summary>
    public sealed class CharacterClips : ScriptableObject
    {
        [Serializable]
        public struct Entry
        {
            public BodyClip Id;
            public AnimationClip Clip;
        }

        public Entry[] entries = Array.Empty<Entry>();
    }
}
