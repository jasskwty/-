using System;

namespace CrimeEngine.Core.Staging
{
    /// <summary>
    /// Holds a frame rate by changing the rendering resolution. It drops quickly when frames take too long and climbs
    /// back slowly once there has been room for a while, so the picture never pumps up and down.
    /// </summary>
    public sealed class ResolutionController
    {
        /// <summary>Part of the frame that may be used. The rest absorbs small spikes.</summary>
        private const double Budget = 0.93;

        private const double LargestDrop = 12;
        private const double LargestRise = 2;
        private const double RoomBeforeRising = 0.88;
        private const double SecondsBeforeRising = 0.75;
        private const double Smoothing = 0.25;

        private readonly double _lowest;
        private readonly double _highest;
        private double _smoothed;
        private double _calm;

        /// <param name="lowest">Smallest allowed percentage.</param>
        /// <param name="highest">Largest allowed percentage.</param>
        public ResolutionController(double lowest, double highest)
        {
            if (lowest <= 0 || highest < lowest)
            {
                throw new ArgumentOutOfRangeException(nameof(lowest));
            }

            _lowest = lowest;
            _highest = highest;
            Percentage = highest;
        }

        /// <summary>Resolution of each axis in percent.</summary>
        public double Percentage { get; private set; }

        /// <summary>Feeds one measurement.</summary>
        /// <param name="gpuMilliseconds">Time the graphics card needed for a frame.</param>
        /// <param name="frameRate">The rate to hold.</param>
        /// <param name="elapsedSeconds">Time since the last measurement.</param>
        public double Update(double gpuMilliseconds, double frameRate, double elapsedSeconds)
        {
            if (gpuMilliseconds <= 0 || frameRate <= 0)
            {
                return Percentage;
            }

            double allowed = 1000.0 / frameRate * Budget;
            _smoothed = _smoothed <= 0 ? gpuMilliseconds : _smoothed + (gpuMilliseconds - _smoothed) * Smoothing;
            double load = Math.Max(_smoothed, gpuMilliseconds > allowed * 1.5 ? gpuMilliseconds : 0) / allowed;

            // The cost of a frame grows with the number of pixels, which is the square of the percentage.
            double ideal = Percentage / Math.Sqrt(load);
            if (load > 1)
            {
                _calm = 0;
                Percentage = Math.Max(_lowest, Math.Max(ideal, Percentage - LargestDrop));
            }
            else if (load < RoomBeforeRising)
            {
                _calm += elapsedSeconds;
                if (_calm >= SecondsBeforeRising)
                {
                    Percentage = Math.Min(_highest, Math.Min(ideal, Percentage + LargestRise));
                }
            }
            else
            {
                _calm = 0;
            }

            return Percentage;
        }
    }
}
