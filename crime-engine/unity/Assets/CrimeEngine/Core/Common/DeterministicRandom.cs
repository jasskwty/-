using System;
using System.Collections.Generic;

namespace CrimeEngine.Core.Common
{
    /// <summary>
    /// PCG32 generator. System.Random is not guaranteed to produce the same sequence on every runtime,
    /// and a case must be reproducible from its seed on every platform.
    /// </summary>
    public sealed class DeterministicRandom
    {
        private const ulong Multiplier = 6364136223846793005UL;

        private readonly ulong _increment;
        private readonly ulong _seed;
        private ulong _state;

        public DeterministicRandom(ulong seed, ulong stream = 54UL)
        {
            _seed = seed;
            _increment = (stream << 1) | 1UL;
            _state = 0UL;
            NextUInt();
            _state += seed;
            NextUInt();
        }

        public uint NextUInt()
        {
            ulong old = _state;
            _state = unchecked(old * Multiplier + _increment);
            uint xorShifted = (uint)(((old >> 18) ^ old) >> 27);
            int rotation = (int)(old >> 59);
            return (xorShifted >> rotation) | (xorShifted << ((-rotation) & 31));
        }

        /// <summary>Uniform integer in [minInclusive, maxExclusive) without modulo bias.</summary>
        public int Range(int minInclusive, int maxExclusive)
        {
            if (maxExclusive <= minInclusive)
            {
                throw new ArgumentOutOfRangeException(nameof(maxExclusive), "The range must contain at least one value.");
            }

            uint span = (uint)(maxExclusive - (long)minInclusive);
            uint threshold = (uint)(-(int)span) % span;
            while (true)
            {
                uint value = NextUInt();
                if (value >= threshold)
                {
                    return (int)(minInclusive + (long)(value % span));
                }
            }
        }

        public double NextDouble()
        {
            return NextUInt() * (1.0 / 4294967296.0);
        }

        public double Range(double min, double max)
        {
            return min + (max - min) * NextDouble();
        }

        public bool Chance(double probability)
        {
            return NextDouble() < probability;
        }

        public T Pick<T>(IReadOnlyList<T> items)
        {
            if (items == null || items.Count == 0)
            {
                throw new ArgumentException("Cannot pick from an empty list.", nameof(items));
            }

            return items[Range(0, items.Count)];
        }

        public T PickWeighted<T>(IReadOnlyList<T> items, Func<T, double> weight)
        {
            double total = 0;
            for (int i = 0; i < items.Count; i++)
            {
                total += Math.Max(0, weight(items[i]));
            }

            if (total <= 0)
            {
                return Pick(items);
            }

            double roll = NextDouble() * total;
            for (int i = 0; i < items.Count; i++)
            {
                roll -= Math.Max(0, weight(items[i]));
                if (roll < 0)
                {
                    return items[i];
                }
            }

            return items[items.Count - 1];
        }

        public List<T> Sample<T>(IReadOnlyList<T> items, int count)
        {
            var pool = new List<T>(items);
            Shuffle(pool);
            if (count < pool.Count)
            {
                pool.RemoveRange(count, pool.Count - count);
            }

            return pool;
        }

        public void Shuffle<T>(IList<T> items)
        {
            for (int i = items.Count - 1; i > 0; i--)
            {
                int j = Range(0, i + 1);
                T swap = items[i];
                items[i] = items[j];
                items[j] = swap;
            }
        }

        /// <summary>
        /// Creates an independent stream. Each generation stage uses its own fork, so adding a random call to
        /// one stage does not reshuffle all the others.
        /// </summary>
        public DeterministicRandom Fork(string label)
        {
            ulong hash = 14695981039346656037UL;
            foreach (char c in label)
            {
                hash = unchecked((hash ^ c) * 1099511628211UL);
            }

            return new DeterministicRandom(unchecked(_seed * 0x9E3779B97F4A7C15UL ^ hash), hash >> 1);
        }
    }
}
