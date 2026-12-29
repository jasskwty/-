using System;
using CrimeEngine.Core.Model;
using UnityEngine;

namespace CrimeEngine.Gameplay
{
    /// <summary>The prefab of every evidence model, filled in by the project builder.</summary>
    public sealed class EvidenceLibrary : ScriptableObject
    {
        [Serializable]
        public struct Entry
        {
            public string ModelId;
            public GameObject Prefab;
        }

        public Entry[] entries = Array.Empty<Entry>();

        [Tooltip("The small numbered tent that is put beside a find.")] public GameObject marker;

        public GameObject Find(string modelId)
        {
            GameObject prefab = Look(modelId);
            return prefab != null ? prefab : throw new ArgumentException("No prefab for the evidence model " + modelId + ".");
        }

        /// <summary>Some things lie differently in some spots: a key on a door sticks in the lock.</summary>
        public GameObject Find(string modelId, AnchorKind anchor)
        {
            GameObject prefab = Look(modelId + "__" + anchor);
            return prefab != null ? prefab : Find(modelId);
        }

        private GameObject Look(string modelId)
        {
            return Array.Find(entries, entry => entry.ModelId == modelId).Prefab;
        }
    }
}
