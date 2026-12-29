using UnityEngine;

namespace CrimeEngine.Gameplay
{
    /// <summary>Something the detective can use with one key.</summary>
    public abstract class Interactable : MonoBehaviour
    {
        /// <summary>What using it does, as a short verb phrase.</summary>
        public abstract string Prompt { get; }

        public virtual bool IsAvailable => true;

        /// <summary>Where the hand goes.</summary>
        public virtual Vector3 HandPoint => transform.position;

        public abstract void Use(Game game);
    }
}
