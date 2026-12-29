using CrimeEngine.Core.Staging;
using UnityEngine;
using UnityEngine.Rendering;

namespace CrimeEngine.Rendering
{
    /// <summary>Measures the graphics card and lets HDRP render at the resolution that holds the frame rate.</summary>
    public sealed class FrameRateGovernor : MonoBehaviour
    {
        private const float LowestPercentage = 50f;

        private readonly FrameTiming[] _timings = new FrameTiming[1];
        private readonly ResolutionController _controller = new ResolutionController(LowestPercentage, 100);
        private GraphicsDirector _graphics;

        /// <summary>Resolution of each axis in percent.</summary>
        public float Percentage => (float)_controller.Percentage;

        /// <summary>Time the graphics card needed for the last measured frame.</summary>
        public float GpuMilliseconds { get; private set; }

        public void Initialize(GraphicsDirector graphics)
        {
            _graphics = graphics;
            DynamicResolutionHandler.SetDynamicResScaler(() => Percentage, DynamicResScalePolicyType.ReturnsPercentage);
        }

        private void Update()
        {
            FrameTimingManager.CaptureFrameTimings();
            if (_graphics == null || FrameTimingManager.GetLatestTimings(1, _timings) == 0)
            {
                return;
            }

            GpuMilliseconds = (float)_timings[0].gpuFrameTime;
            _controller.Update(GpuMilliseconds, _graphics.FrameRate, Time.unscaledDeltaTime);
        }
    }
}
