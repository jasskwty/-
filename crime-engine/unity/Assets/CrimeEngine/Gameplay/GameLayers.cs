using UnityEngine;

namespace CrimeEngine.Gameplay
{
    /// <summary>Physics layers and rendering layers. The numbers match the project settings.</summary>
    public static class GameLayers
    {
        public const int Player = 6;

        /// <summary>Items of evidence. They can be looked at but never block a step.</summary>
        public const int Evidence = 7;

        /// <summary>Furniture, walls and floors.</summary>
        public const int SolidMask = 1 << 0;

        public const int UsableMask = SolidMask | (1 << Evidence);

        /// <summary>Rendering layer of traces that only answer to ultraviolet light.</summary>
        public const uint UvReactive = 1u << 1;
    }
}
