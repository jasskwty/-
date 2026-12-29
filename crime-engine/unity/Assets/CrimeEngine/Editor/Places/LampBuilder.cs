using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Audio;
using CrimeEngine.Gameplay;
using CrimeEngine.Rendering;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;

namespace CrimeEngine.Editor
{
    /// <summary>
    /// The lamps of a place with the brightness they have in Blender, and the lights that stand in for what floor and walls
    /// throw back.
    /// </summary>
    internal sealed class LampBuilder
    {
        /// <summary>
        /// Share of the light of a lamp that comes back from the room. Measured against path traced pictures of the places.
        /// </summary>
        private const float BounceShare = 0.45f;

        /// <summary>Weaker lamps leave no visible reflection.</summary>
        private const float BounceThreshold = 200f;

        /// <summary>Reflections of neighbouring lamps melt into one.</summary>
        private const float BounceSpacing = 2.2f;

        /// <summary>A bulb and the glass around it are never farther apart.</summary>
        private const float GlowDistance = 0.4f;
        private const float SamePlace = 0.1f;

        private readonly Transform _model;
        private readonly Transform _lamps;
        private readonly Transform _reflections;
        private readonly PlaceDescription _description;
        private readonly MaterialTable _materials;
        private readonly LoopEmitter[] _loops;
        private readonly BuildLog _log;
        private readonly List<Light> _evening = new List<Light>();
        private readonly List<object> _humming = new List<object>();
        private readonly List<Bounce> _bounces = new List<Bounce>();

        public LampBuilder(Transform root, Transform model, PlaceDescription description, MaterialTable materials, LoopEmitter[] loops, BuildLog log)
        {
            _model = model;
            _description = description;
            _materials = materials;
            _loops = loops;
            _log = log;
            _lamps = Models.Child(root, "Lamps");
            _reflections = Models.Child(root, "Bounce");
        }

        /// <summary>Lamps that are switched on when it gets dark.</summary>
        public Light[] Evening => _evening.ToArray();

        /// <summary>What <see cref="Place.HummingLamp"/> needs.</summary>
        public object[] Humming => _humming.ToArray();

        /// <summary>What <see cref="Place.GlowingPart"/> needs.</summary>
        public object[] Glows { get; private set; }

        public CompanionLight[] Bounces { get; private set; }

        public void Build()
        {
            var flickering = new List<(LampMark Mark, Light Light)>();

            // Lamps that flicker come first, because others follow them. Then the strongest ones.
            LampMark[] marks = _description.Lamps.OrderByDescending(mark => mark.Flicker.HasValue).ThenByDescending(mark => mark.Lumen).ToArray();
            foreach (LampMark mark in marks)
            {
                Light lamp = Create(mark);
                Light leader = flickering.FirstOrDefault(other => Vector3.Distance(other.Mark.At, mark.At) < SamePlace).Light;
                if (mark.Flicker.HasValue)
                {
                    AddFlicker(mark, lamp);
                    flickering.Add((mark, lamp));
                }
                else if (leader != null)
                {
                    // The tube that belongs to the beam of the same lamp.
                    Wiring.Set(lamp.gameObject.AddComponent<CompanionLight>(), new { source = leader });
                }

                if (mark.Evening)
                {
                    _evening.Add(lamp);
                }

                if (mark.Lumen >= BounceThreshold && IsInside(mark.At))
                {
                    Reflect(mark, leader != null ? leader : lamp);
                }
            }

            Bounces = _bounces.Select(CreateBounce).ToArray();
            Glows = FindGlows().ToArray();
        }

        private bool IsInside(Vector3 point)
        {
            return _description.Probes.Any(probe => new Bounds(probe.At, probe.Size + Vector3.one * 0.05f).Contains(point));
        }

        private Light Create(LampMark mark)
        {
            Transform item = Models.Child(_lamps, mark.Kind + "_" + (_lamps.childCount + 1));

            // The long side of tubes and panels is their local x axis.
            item.SetPositionAndRotation(mark.At, Quaternion.LookRotation(mark.To, Vector3.Cross(mark.To, mark.Along)));
            HDAdditionalLightData data = item.gameObject.AddHDLight(TypeOf(mark.Kind));
            var light = item.GetComponent<Light>();
            light.range = mark.Range;
            switch (mark.Kind)
            {
                case LampKind.Spot:
                    light.spotAngle = mark.Angle;
                    light.innerSpotAngle = mark.Angle * mark.Inner * 0.01f;
                    data.shapeRadius = mark.Size.x;

                    // The numbers of the lamps say how much light really leaves them. The shade sends all of it into the cone.
                    light.enableSpotReflector = true;
                    break;
                case LampKind.Point:
                    data.shapeRadius = mark.Size.x;
                    break;
                default:
                    light.areaSize = mark.Size;
                    data.displayAreaLightEmissiveMesh = false;
                    break;
            }

            light.lightUnit = LightUnit.Lumen;
            light.intensity = LightUnitUtils.ConvertIntensity(light, mark.Lumen, LightUnit.Lumen, LightUnitUtils.GetNativeLightUnit(light.type));
            light.useColorTemperature = !mark.Color.HasValue;
            light.colorTemperature = mark.Kelvin;
            light.color = mark.Color ?? Color.white;
            data.affectsVolumetric = mark.Haze > 0f;
            data.volumetricDimmer = mark.Haze;
            SetShadows(mark, data);
            return light;
        }

        private static LightType TypeOf(LampKind kind)
        {
            switch (kind)
            {
                case LampKind.Spot:
                    return LightType.Spot;
                case LampKind.Point:
                    return LightType.Point;
                case LampKind.Rectangle:
                    return LightType.Rectangle;
                default:
                    return LightType.Tube;
            }
        }

        /// <summary>
        /// The shadows of furniture are drawn once, when the lamp goes on. Only people, doors and evidence are drawn again in
        /// every frame.
        /// </summary>
        private static void SetShadows(LampMark mark, HDAdditionalLightData data)
        {
            data.EnableShadows(mark.Shadows);
            if (!mark.Shadows)
            {
                return;
            }

            data.SetShadowNearPlane(mark.Near);
            data.SetShadowResolutionOverride(false);
            data.SetShadowResolutionLevel(mark.Kind == LampKind.Point ? 0 : 1);
            data.SetShadowUpdateMode(ShadowUpdateMode.OnEnable);
            data.alwaysDrawDynamicShadows = true;
        }

        private void AddFlicker(LampMark mark, Light lamp)
        {
            Renderer tube = mark.Glow != null ? Models.Find(_model, mark.Glow, true).GetComponent<Renderer>() : null;
            var flicker = lamp.gameObject.AddComponent<FlickeringLight>();
            Wiring.Set(flicker, new { tube, calmSeconds = mark.Flicker.Value.x, depth = mark.Flicker.Value.y });
            if (!mark.Hum)
            {
                return;
            }

            LoopEmitter hum = _loops.Where(loop => loop.Loop == LoopId.NeonHum)
                .OrderBy(loop => Vector3.Distance(loop.transform.position, mark.At)).FirstOrDefault();
            if (hum == null)
            {
                _log.Warning(_description.Environment + " has a humming lamp without its sound.");
                return;
            }

            _humming.Add(new { Lamp = flicker, Hum = hum });
        }

        /// <summary>Adds the light that a lamp gets back from the room to the nearest reflection.</summary>
        private void Reflect(LampMark mark, Light source)
        {
            Vector3 direction = mark.To.normalized;
            bool isHit = Physics.Raycast(mark.At + direction * 0.05f, direction, out RaycastHit surface, mark.Range, GameLayers.SolidMask, QueryTriggerInteraction.Ignore);
            Vector3 at = mark.At + direction * Mathf.Min(1.2f, (isHit ? surface.distance : mark.Range) * 0.5f);
            bool isSteady = source.GetComponent<FlickeringLight>() == null;
            Bounce near = _bounces.Find(other => other.Source == source
                || isSteady && other.IsSteady && other.IsEvening == mark.Evening && Vector3.Distance(other.At, at) < BounceSpacing);
            if (near == null)
            {
                near = new Bounce { Source = source, IsSteady = isSteady, IsEvening = mark.Evening };
                _bounces.Add(near);
            }

            float share = mark.Lumen / (near.Lumen + mark.Lumen);
            near.At = Vector3.Lerp(near.At, at, share);
            near.Kelvin = Mathf.Lerp(near.Kelvin, mark.Kelvin, share);
            near.Range = Mathf.Max(near.Range, mark.Range);
            near.Lumen += mark.Lumen;
        }

        private CompanionLight CreateBounce(Bounce bounce)
        {
            Transform item = Models.Child(_reflections, "Bounce_" + (_reflections.childCount + 1));
            item.position = bounce.At;
            HDAdditionalLightData data = item.gameObject.AddHDLight(LightType.Point);
            var light = item.GetComponent<Light>();
            light.range = Mathf.Max(6f, bounce.Range);
            light.lightUnit = LightUnit.Lumen;
            light.intensity = LightUnitUtils.ConvertIntensity(light, bounce.Lumen * BounceShare, LightUnit.Lumen, LightUnit.Candela);

            // Walls and wooden floors take some of the blue out of it.
            light.useColorTemperature = true;
            light.colorTemperature = bounce.Kelvin * 0.92f;
            data.shapeRadius = 0.4f;
            data.affectSpecular = false;
            data.affectsVolumetric = false;
            data.EnableShadows(false);
            var companion = item.gameObject.AddComponent<CompanionLight>();
            Wiring.Set(companion, new { source = bounce.Source });
            return companion;
        }

        /// <summary>Bulbs and shades of the evening lamps, and all street lamps.</summary>
        private IEnumerable<object> FindGlows()
        {
            var glowing = new HashSet<string>(_materials.Materials
                .Where(entry => entry.Glow > 0f && entry.Name.StartsWith("Lamp", StringComparison.Ordinal)).Select(entry => entry.Name));
            foreach (MeshRenderer renderer in _model.GetComponentsInChildren<MeshRenderer>(true))
            {
                Material[] materials = renderer.sharedMaterials;
                for (int i = 0; i < materials.Length; i++)
                {
                    if (glowing.Contains(materials[i].name) && GoesOut(renderer, i))
                    {
                        yield return new { Target = renderer, MaterialIndex = i };
                    }
                }
            }
        }

        private bool GoesOut(MeshRenderer renderer, int part)
        {
            if (renderer.name.StartsWith("StreetLamp", StringComparison.Ordinal))
            {
                return true;
            }

            Bounds bounds = Models.MeshOf(renderer.transform).GetSubMesh(part).bounds;
            LampMark nearest = null;
            float best = GlowDistance;
            foreach (LampMark mark in _description.Lamps)
            {
                float distance = Mathf.Sqrt(bounds.SqrDistance(renderer.transform.InverseTransformPoint(mark.At)));
                if (distance < best)
                {
                    nearest = mark;
                    best = distance;
                }
            }

            return nearest != null && nearest.Evening;
        }

        private sealed class Bounce
        {
            public Light Source;
            public Vector3 At;
            public float Lumen;
            public float Kelvin;
            public float Range;
            public bool IsSteady;
            public bool IsEvening;
        }
    }
}
