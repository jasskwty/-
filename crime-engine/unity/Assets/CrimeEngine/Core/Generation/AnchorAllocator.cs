using System.Collections.Generic;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation
{
    /// <summary>Hands out physical spots so that two items never share one.</summary>
    internal sealed class AnchorAllocator
    {
        private readonly Dictionary<string, HashSet<int>> _used = new Dictionary<string, HashSet<int>>();

        /// <summary>Takes a free slot on the first preferred anchor that still has one.</summary>
        public bool TryTake(string locationId, DeterministicRandom random, IReadOnlyList<AnchorKind> preferred, out AnchorKind anchor, out int slot)
        {
            foreach (AnchorKind candidate in preferred)
            {
                string key = locationId + "/" + candidate;
                if (!_used.TryGetValue(key, out HashSet<int> used))
                {
                    used = new HashSet<int>();
                    _used[key] = used;
                }

                int capacity = EnvironmentCatalog.Slots[candidate];
                if (used.Count >= capacity)
                {
                    continue;
                }

                int start = random.Range(0, capacity);
                for (int i = 0; i < capacity; i++)
                {
                    int index = (start + i) % capacity;
                    if (used.Add(index))
                    {
                        anchor = candidate;
                        slot = index;
                        return true;
                    }
                }
            }

            anchor = default;
            slot = -1;
            return false;
        }
    }
}
