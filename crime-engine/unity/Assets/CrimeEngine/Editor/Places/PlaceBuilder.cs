using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using CrimeEngine.Audio;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;
using CrimeEngine.Gameplay;
using CrimeEngine.Rendering;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;
using UnityEngine.SceneManagement;
using Object = UnityEngine.Object;

namespace CrimeEngine.Editor
{
    /// <summary>
    /// Turns the model of a place and the list that Blender wrote beside it into a scene: light, colliders, drawers that
    /// open, spots for evidence, sounds, rain and curtains.
    /// </summary>
    internal sealed class PlaceBuilder
    {
        private const StaticEditorFlags StillFlags =
            StaticEditorFlags.ContributeGI | StaticEditorFlags.OccluderStatic | StaticEditorFlags.OccludeeStatic | StaticEditorFlags.ReflectionProbeStatic;

        /// <summary>The corner of a rug can be lifted within this distance of what lies below it.</summary>
        private const float LiftMargin = 0.25f;
        private const float RugThickness = 0.014f;

        private readonly EnvironmentKind _kind;
        private readonly PlaceDescription _description;
        private readonly MaterialTable _materials;
        private readonly BuildLog _log;
        private Transform _root;
        private Transform _model;

        public PlaceBuilder(EnvironmentKind kind, MaterialTable materials, BuildLog log)
        {
            _kind = kind;
            _materials = materials;
            _log = log;
            _description = DescriptionReader.Read<PlaceDescription>(BuildPaths.Environments + "/" + kind + ".json");
            if (_description.Environment != kind)
            {
                throw new InvalidDataException("The list belongs to " + _description.Environment + ".");
            }
        }

        public void Build()
        {
            Scene scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            var place = new GameObject("Place").AddComponent<Place>();
            _root = place.transform;
            _model = Models.Add(BuildPaths.Environments + "/" + _kind + ".fbx", _root);

            PrepareObjects();
            Dictionary<string, Openable> openables = _description.Openables.ToDictionary(mark => mark.Part, AddOpenable);
            LoopEmitter[] loops = AddLoops();

            // Lamps look for the surface below them, so everything solid has to be known to the physics by now.
            Physics.SyncTransforms();
            var lamps = new LampBuilder(_root, _model, _description, _materials, loops, _log);
            lamps.Build();
            Wiring.Set(place, new
            {
                environment = _kind,
                day = AddDay(),
                spawn = AddMark("Spawn", _description.Spawn),
                evidencePoints = AddPoints(openables),
                views = AddViews(),
                suspectSeat = AddMark("SuspectSeat", _description.SuspectSeat),
                detectiveSeat = AddMark("DetectiveSeat", _description.DetectiveSeat),
                wallClock = AddClock(),
                loops,
                hummingLamps = lamps.Humming,
                rain = _description.Rain.Select(AddRain).ToArray(),
                eveningLamps = lamps.Evening,
                eveningGlows = lamps.Glows,
                bounceLights = lamps.Bounces,
                probes = AddProbes(),
                hasBakedLight = false,
                curtains = _description.Cloth.Select(AddCurtain).ToArray(),
                variations = _description.Variations.Select(DescribeVariation).ToArray(),
                tints = _description.Tints.Select(DescribeTint).ToArray(),
                reverb = _description.Reverb
            });
            AddWorkstations();

            if (!EditorSceneManager.SaveScene(scene, BuildPaths.Scene(_kind.ToString())))
            {
                throw new IOException("The scene could not be saved.");
            }
        }

        private Transform Find(string name)
        {
            return Models.Find(_model, name, true);
        }

        private Transform Group(string name)
        {
            return Models.Child(_root, name);
        }

        /// <summary>Whether a list names an object or something it is a part of.</summary>
        private bool IsNamed(ICollection<string> names, Transform item)
        {
            for (Transform part = item; part != _model; part = part.parent)
            {
                if (names.Contains(part.name))
                {
                    return true;
                }
            }

            return false;
        }

        /// <summary>Colliders, shadows and the marks that let the renderer work ahead for everything that never moves.</summary>
        private void PrepareObjects()
        {
            var open = new HashSet<string>(_description.NoCollider);
            var bright = new HashSet<string>(_description.NoShadow);
            var alive = new HashSet<string>(_description.Moving.Concat(_description.Cloth).Concat(_description.Rain).Concat(_description.Loose)
                .Concat(_description.Variations.SelectMany(group => group).SelectMany(option => option)));
            foreach (Renderer renderer in _model.GetComponentsInChildren<Renderer>(true))
            {
                Transform item = renderer.transform;
                if (IsNamed(bright, item) || MaterialStep.IsClear(renderer))
                {
                    renderer.shadowCastingMode = ShadowCastingMode.Off;
                }

                if (!IsNamed(open, item) && item.TryGetComponent(out MeshFilter filter))
                {
                    item.gameObject.AddComponent<MeshCollider>().sharedMesh = filter.sharedMesh;
                }

                if (!IsNamed(alive, item))
                {
                    MakeStill(renderer);
                }
            }

            foreach (SurfaceMark mark in _description.Surfaces)
            {
                Find(mark.Object).gameObject.AddComponent<SurfaceSound>().Footstep = mark.Sound;
            }
        }

        private static void MakeStill(Renderer renderer)
        {
            GameObjectUtility.SetStaticEditorFlags(renderer.gameObject, StillFlags);
            renderer.staticShadowCaster = true;
            renderer.motionVectorGenerationMode = MotionVectorGenerationMode.Camera;
            renderer.rayTracingMode = UnityEngine.Experimental.Rendering.RayTracingMode.Static;
            if (renderer is MeshRenderer mesh)
            {
                mesh.receiveGI = ReceiveGI.LightProbes;
            }
        }

        /// <summary>Cases are written before anybody has seen the room, so every spot they may use has to exist.</summary>
        private IEnumerable<string> MissingPoints()
        {
            return EnvironmentCatalog.IsSearchable(_kind)
                ? from anchor in EnvironmentCatalog.Slots
                  from slot in Enumerable.Range(0, anchor.Value)
                  where !_description.Points.Any(point => point.Kind == anchor.Key && point.Slot == slot)
                  select anchor.Key + " " + slot
                : Enumerable.Empty<string>();
        }

        private Openable AddOpenable(OpenablePart mark)
        {
            Transform item = Find(mark.Part);
            bool isCloth = mark.Motion == Openable.MotionKind.Shape;
            SkinnedMeshRenderer cloth = isCloth ? item.GetComponent<SkinnedMeshRenderer>() : null;
            if (isCloth)
            {
                PrepareRug(item, cloth);
            }

            var openable = item.gameObject.AddComponent<Openable>();
            Wiring.Set(openable, new
            {
                motion = mark.Motion,
                part = isCloth ? null : item,
                axis = mark.Axis,
                amount = mark.Amount,
                shape = cloth,
                seconds = mark.Seconds,
                noun = mark.Noun,
                openSound = SoundOf(mark.Open),
                closeSound = SoundOf(mark.Close)
            });
            return openable;
        }

        /// <summary>Nobody stumbles over a rug, so it has no collider. A thin area above its corner takes the hand instead.</summary>
        private void PrepareRug(Transform rug, SkinnedMeshRenderer cloth)
        {
            Mesh mesh = cloth.sharedMesh;
            Bounds bounds = mesh.bounds;
            var lifted = new Vector3[mesh.vertexCount];
            mesh.GetBlendShapeFrameVertices(0, 0, lifted, null, null);
            Vector3[] points = mesh.vertices;
            Bounds reach = bounds;
            for (int i = 0; i < points.Length; i++)
            {
                reach.Encapsulate(points[i] + lifted[i]);
            }

            cloth.localBounds = reach;
            Vector3[] hidden = _description.Points.Where(point => point.Cover == rug.name).Select(point => rug.InverseTransformPoint(point.At)).ToArray();
            if (hidden.Length == 0)
            {
                throw new InvalidDataException("Nothing can lie below " + rug.name + ".");
            }

            var area = new Bounds(hidden[0], Vector3.zero);
            foreach (Vector3 point in hidden)
            {
                area.Encapsulate(point);
            }

            area.Expand(2f * LiftMargin);
            Vector3 low = Vector3.Max(area.min, bounds.min);
            Vector3 high = Vector3.Min(area.max, bounds.max);
            var trigger = rug.gameObject.AddComponent<BoxCollider>();
            trigger.isTrigger = true;
            trigger.center = new Vector3((low.x + high.x) * 0.5f, RugThickness * 0.5f, (low.z + high.z) * 0.5f);
            trigger.size = new Vector3(high.x - low.x, RugThickness, high.z - low.z);
        }

        private static SoundId SoundOf(string name)
        {
            // A safe closes with the sound of a heavy door.
            return name == "SafeClose" ? SoundId.DoorClose : (SoundId)Enum.Parse(typeof(SoundId), name);
        }

        private Transform AddMark(string name, Mark mark)
        {
            return mark == null ? null : Put(_root, name, mark);
        }

        private static Transform Put(Transform parent, string name, Mark mark)
        {
            Transform point = Models.Child(parent, name);
            point.SetPositionAndRotation(mark.At, mark.Rotation);
            return point;
        }

        private object[] AddPoints(IReadOnlyDictionary<string, Openable> openables)
        {
            foreach (string missing in MissingPoints())
            {
                _log.Error(_kind + " has no place for evidence at " + missing + ".");
            }

            Transform group = Group("Points");
            return _description.Points.Select(mark =>
            {
                string name = mark.Kind + "_" + mark.Slot;
                return (object)new
                {
                    mark.Kind,
                    mark.Slot,
                    Point = Put(mark.Part != null ? Find(mark.Part) : group, name, mark),
                    Cover = mark.Cover != null ? openables[mark.Cover] : null,
                    Outside = mark.Outside != null ? Put(Find(mark.Cover), name + "_Outside", mark.Outside) : null
                };
            }).ToArray();
        }

        private Transform[] AddViews()
        {
            Transform group = Group("Views");
            return _description.Views.Select((mark, index) =>
            {
                Transform view = Models.Child(group, "View_" + (index + 1));
                view.SetPositionAndRotation(mark.At, Quaternion.LookRotation(mark.To));
                return view;
            }).ToArray();
        }

        private LoopEmitter[] AddLoops()
        {
            Transform group = Group("Sounds");
            return _description.Loops.Select(mark =>
            {
                Transform item = Models.Child(group, mark.Loop.ToString());
                item.position = mark.At;
                var emitter = item.gameObject.AddComponent<LoopEmitter>();
                item.GetComponent<AudioSource>().playOnAwake = false;
                emitter.Configure(mark.Loop, mark.Volume, mark.Near, mark.Far, mark.Loop == LoopId.RoomTone);
                return emitter;
            }).ToArray();
        }

        private void AddWorkstations()
        {
            Transform group = Group("Workstations");
            foreach (WorkstationMark mark in _description.Workstations)
            {
                Transform item = Models.Child(group, mark.Screen.ToString());
                item.position = mark.At;
                var area = item.gameObject.AddComponent<BoxCollider>();
                area.isTrigger = true;
                area.size = mark.Size;
                Transform handle = Models.Child(item, "Handle");
                handle.position = mark.Handle;
                Wiring.Set(item.gameObject.AddComponent<Workstation>(), new { screen = mark.Screen, prompt = mark.Prompt, handle });
            }
        }

        /// <summary>The hands lie flat before the dial. The direction in which they are thin is the one they turn around.</summary>
        private ClockHands AddClock()
        {
            Transform second = Find("Clock_Second");
            Bounds needle = Models.MeshOf(second).bounds;
            Vector3 axis = needle.size.x < needle.size.z ? Vector3.right * Mathf.Sign(needle.center.x) : Vector3.forward * Mathf.Sign(needle.center.z);
            var clock = Find("Clock").gameObject.AddComponent<ClockHands>();
            Wiring.Set(clock, new { hour = Find("Clock_Hour"), minute = Find("Clock_Minute"), second, axis });
            return clock;
        }

        private DayCycle AddDay()
        {
            Transform item = Group("Day");
            Transform sunItem = Models.Child(item, "Sun");
            sunItem.rotation = Quaternion.Euler(50f, -30f, 0f);
            HDAdditionalLightData data = sunItem.gameObject.AddHDLight(LightType.Directional);
            var sun = sunItem.GetComponent<Light>();
            sun.lightUnit = LightUnit.Lux;
            sun.intensity = 10000f;
            sun.useColorTemperature = false;
            data.angularDiameter = 0.53f;
            data.EnableShadows(true);
            data.SetShadowResolutionOverride(false);
            data.SetShadowResolutionLevel(1);
            var day = item.gameObject.AddComponent<DayCycle>();
            Wiring.Set(day, new { sun, haze = _description.Haze, exposureCompensation = _description.Exposure, lampBalance = _description.Balance });
            return day;
        }

        /// <summary>Raindrops on a window: one surface that catches the light, and one on top of it that bends the view.</summary>
        private GameObject AddRain(string name)
        {
            Transform pane = Find(name);
            pane.gameObject.AddComponent<FlipbookSurface>();
            Mesh mesh = Models.MeshOf(pane);
            Transform bend = Models.Child(pane, "Bend");
            bend.gameObject.AddComponent<MeshFilter>().sharedMesh = mesh;
            var renderer = bend.gameObject.AddComponent<MeshRenderer>();
            renderer.sharedMaterials = Enumerable.Repeat(BuildPaths.Load<Material>(BuildPaths.Material(MaterialStep.RainBend)), mesh.subMeshCount).ToArray();
            renderer.shadowCastingMode = ShadowCastingMode.Off;
            bend.gameObject.AddComponent<FlipbookSurface>();
            return pane.gameObject;
        }

        private Curtain AddCurtain(string name)
        {
            GameObject item = Find(name).gameObject;
            var still = item.GetComponent<MeshRenderer>();
            Material[] materials = still.sharedMaterials;
            Mesh mesh = Models.MeshOf(item.transform);
            Object.DestroyImmediate(still);
            Object.DestroyImmediate(item.GetComponent<MeshFilter>());

            var renderer = item.AddComponent<SkinnedMeshRenderer>();
            renderer.sharedMesh = mesh;
            renderer.sharedMaterials = materials;
            Bounds bounds = mesh.bounds;
            bounds.Expand(0.8f);
            renderer.localBounds = bounds;

            var cloth = item.AddComponent<Cloth>();
            cloth.stretchingStiffness = 0.95f;
            cloth.bendingStiffness = 0.25f;
            cloth.damping = 0.18f;
            cloth.friction = 0.4f;
            cloth.worldVelocityScale = 0f;
            cloth.worldAccelerationScale = 0f;
            return item.AddComponent<Curtain>();
        }

        private object DescribeVariation(string[][] options)
        {
            string[] odd = options.Where(option => option.Length != 1).Select(option => string.Join(" + ", option)).ToArray();
            if (odd.Length > 0)
            {
                throw new InvalidDataException("An alternative has to be exactly one object, not " + odd[0] + ".");
            }

            return new { Options = options.Select(option => Find(option[0]).gameObject).ToArray() };
        }

        private object DescribeTint(TintMark mark)
        {
            var target = Find(mark.Object).GetComponent<Renderer>();
            int index = Array.FindIndex(target.sharedMaterials, material => material.name == mark.Material);
            if (index < 0)
            {
                throw new InvalidDataException(mark.Object + " has no material named " + mark.Material + ".");
            }

            return new { Target = target, MaterialIndex = index, mark.Colors };
        }

        /// <summary>Reflections of the room for everything the screen cannot show.</summary>
        private HDAdditionalReflectionData[] AddProbes()
        {
            Transform group = Group("Probes");
            return _description.Probes.Select((mark, index) =>
            {
                Transform item = Models.Child(group, "Probe_" + (index + 1));
                item.position = mark.At;
                var probe = item.gameObject.AddComponent<HDAdditionalReflectionData>();
                probe.mode = ProbeSettings.Mode.Realtime;
                probe.realtimeMode = ProbeSettings.RealtimeMode.OnDemand;
                probe.influenceVolume.shape = InfluenceShape.Box;
                probe.influenceVolume.boxSize = mark.Size;
                probe.influenceVolume.boxBlendDistancePositive = Vector3.one * 0.3f;
                probe.influenceVolume.boxBlendDistanceNegative = Vector3.one * 0.3f;
                probe.settingsRaw.cameraSettings.frustum.nearClipPlaneRaw = 0.05f;
                probe.settingsRaw.cameraSettings.frustum.farClipPlaneRaw = 90f;
                probe.settingsRaw.cameraSettings.culling.cullingMask = ~(1 << GameLayers.Player | 1 << GameLayers.Evidence);
                return probe;
            }).ToArray();
        }
    }
}
