using System.Collections.Generic;
using CrimeEngine.Rendering;
using UnityEngine;

namespace CrimeEngine.Gameplay
{
    /// <summary>Drifts slowly from one prepared view of a place to the next, behind the menu and while arriving.</summary>
    public sealed class MenuView : ICameraSubject
    {
        private const float SecondsPerView = 14f;
        private const float DriftMetres = 0.35f;
        private const float FieldOfView = 46f;

        private readonly IReadOnlyList<Transform> _views;
        private float _time;

        public MenuView(IReadOnlyList<Transform> views)
        {
            _views = views;
        }

        public CameraPose Evaluate(float deltaTime)
        {
            _time += deltaTime;
            int index = (int)(_time / SecondsPerView) % _views.Count;
            float t = Mathf.Repeat(_time, SecondsPerView) / SecondsPerView;
            Transform view = _views[index];
            Vector3 drift = view.right * ((t - 0.5f) * DriftMetres) + view.forward * (t * DriftMetres * 0.6f);
            return new CameraPose
            {
                Position = view.position + drift, Rotation = view.rotation, FieldOfView = FieldOfView, FocusDistance = 3.2f, Blur = 0.25f
            };
        }
    }
}
