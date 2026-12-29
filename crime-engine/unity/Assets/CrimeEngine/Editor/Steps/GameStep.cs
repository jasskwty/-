using System.IO;
using System.Linq;
using CrimeEngine.Audio;
using CrimeEngine.Characters;
using CrimeEngine.Core.Model;
using CrimeEngine.Gameplay;
using CrimeEngine.Rendering;
using CrimeEngine.Services;
using CrimeEngine.UI;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;
using UnityEngine.SceneManagement;

namespace CrimeEngine.Editor
{
    /// <summary>
    /// Builds the scene that stays loaded for the whole game: the detective, the tools, the camera, all systems and the
    /// interface. The places are loaded beside it.
    /// </summary>
    internal sealed class GameStep
    {
        private const float BodyHeight = 1.78f;
        private const float BodyRadius = 0.26f;

        /// <summary>Curtains start to give way a little before the body touches them.</summary>
        private const float OutlineRadius = 0.31f;

        private Transform _root;

        private GameStep()
        {
        }

        public static void Run(BuildLog log)
        {
            log.Try("Game scene", () => new GameStep().Build());
        }

        private void Build()
        {
            Scene scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            var game = new GameObject("Game").AddComponent<Game>();
            _root = game.transform;
            GameObject systems = Models.Child(_root, "Systems").gameObject;
            GameObject sounds = Models.Child(_root, "Sound").gameObject;

            var crimeScene = systems.AddComponent<CrimeSceneManager>();
            Wiring.Set(crimeScene, new { library = BuildPaths.Load<EvidenceLibrary>(EvidenceStep.Library) });
            var interrogation = systems.AddComponent<InterrogationSystem>();
            Wiring.Set(interrogation, new { cast = BuildPaths.Load<CharacterCast>(CharacterStep.Cast) });

            var library = BuildPaths.Load<AudioLibrary>(AudioStep.Library);
            var sound = sounds.AddComponent<SoundPlayer>();
            Wiring.Set(sound, new { library });
            var music = sounds.AddComponent<AdaptiveMusic>();
            Wiring.Set(music, new { library });

            CinematicCamera view = AddView(out RoomReverb reverb);
            var graphics = Models.Child(_root, "Graphics").gameObject.AddComponent<GraphicsDirector>();
            Wiring.Set(graphics, new { viewCamera = view.GetComponent<Camera>() });
            Wiring.Set(game, new
            {
                cases = systems.AddComponent<CaseGeneratorManager>(),
                crimeScene,
                interrogation,
                laboratory = systems.AddComponent<ForensicsLabSystem>(),
                prosecutor = systems.AddComponent<ProsecutorSystem>(),
                detective = AddDetective(),
                tools = AddTools(),
                interactor = systems.AddComponent<Interactor>(),
                inspection = AddInspection(),
                time = systems.AddComponent<TimeFlow>(),
                places = systems.AddComponent<PlaceLoader>(),
                view,
                mood = Models.Child(_root, "Mood").gameObject.AddComponent<ScreenMood>(),
                graphics,
                governor = systems.AddComponent<FrameRateGovernor>(),
                sound,
                music,
                pulse = sounds.AddComponent<TensionPulse>(),
                reverb
            });

            var look = Models.Child(_root, "Look").gameObject.AddComponent<Volume>();
            look.isGlobal = true;
            look.sharedProfile = BuildPaths.Load<VolumeProfile>(PipelineStep.LookProfile);
            var screens = new GameObject("Interface").AddComponent<InterfaceRoot>();
            Wiring.Set(screens, new { game, assets = BuildPaths.Load<InterfaceAssets>(InterfaceStep.Assets) });

            if (!EditorSceneManager.SaveScene(scene, BuildPaths.GameScene))
            {
                throw new IOException("The scene could not be saved.");
            }
        }

        private DetectiveController AddDetective()
        {
            GameObject item = Models.Child(_root, "Detective").gameObject;
            item.layer = GameLayers.Player;
            var body = item.AddComponent<CharacterController>();
            body.height = BodyHeight;
            body.radius = BodyRadius;
            body.center = Vector3.up * (BodyHeight * 0.5f);
            body.stepOffset = 0.3f;
            body.slopeLimit = 45f;
            body.skinWidth = 0.03f;
            body.minMoveDistance = 0f;

            var outline = item.AddComponent<CapsuleCollider>();
            outline.isTrigger = true;
            outline.radius = OutlineRadius;
            outline.height = BodyHeight;
            outline.center = body.center;

            CharacterActor prefab = BuildPaths.Load<CharacterCast>(CharacterStep.Cast).male;
            var person = (GameObject)PrefabUtility.InstantiatePrefab(prefab.gameObject, item.transform);
            person.name = "Body";
            Models.SetLayer(person.transform, GameLayers.Player);
            var detective = item.AddComponent<DetectiveController>();
            Wiring.Set(detective, new { actor = person.GetComponent<CharacterActor>(), outline });
            return detective;
        }

        private CinematicCamera AddView(out RoomReverb reverb)
        {
            GameObject item = Models.Child(_root, "View").gameObject;
            item.tag = "MainCamera";
            item.transform.localPosition = Vector3.up * 1.65f;
            var camera = item.AddComponent<Camera>();
            camera.nearClipPlane = 0.04f;
            camera.farClipPlane = 140f;
            camera.fieldOfView = 60f;
            camera.allowDynamicResolution = true;
            item.AddComponent<HDAdditionalCameraData>();
            reverb = item.AddComponent<RoomReverb>();
            return item.AddComponent<CinematicCamera>();
        }

        private InspectionStage AddInspection()
        {
            Transform item = Models.Child(_root, "Inspection");
            var stage = item.gameObject.AddComponent<InspectionStage>();
            Light lamp = AddBeam(item, "Lamp", Vector3.zero, new Beam { Angle = 110f, Inner = 40f, Candela = 24f, Range = 2.5f, Kelvin = 4300f, Near = 0.03f, Radius = 0.05f });
            Wiring.Set(stage, new { lamp });
            return stage;
        }

        private Toolbelt AddTools()
        {
            Transform group = Models.Child(_root, "Tools");
            var table = DescriptionReader.Read<ToolTable>(BuildPaths.ToolTable);
            var held = table.Tools.Select(entry => new
            {
                Kind = entry.Tool,
                Model = AddModel(group, entry.Tool.ToString()),
                entry.Offset,
                entry.Curl,
                entry.Thumb,
                entry.Elbow
            }).ToArray();

            Transform Find(ToolKind tool)
            {
                return held.First(entry => entry.Kind == tool).Model.transform;
            }

            Transform torch = Find(ToolKind.Flashlight);
            Transform violet = Find(ToolKind.UvLight);
            Transform camera = Find(ToolKind.Camera);
            Vector3 violetLamp = PlaceOf(violet, "Lamp");
            Light reveal = AddBeam(violet, "Reveal", violetLamp, new Beam { Angle = 42f, Inner = 15f, Candela = 300f, Range = 5f, IsHidden = true });

            // This one touches nothing but the traces that react to it.
            reveal.GetComponent<HDAdditionalLightData>().lightlayersMask = (UnityEngine.Rendering.HighDefinition.RenderingLayerMask)GameLayers.UvReactive;

            var tools = group.gameObject.AddComponent<Toolbelt>();
            Wiring.Set(tools, new
            {
                tools = held.Select(entry => new
                {
                    entry.Kind,
                    entry.Model,
                    entry.Offset,
                    Grip = AddWrist(entry.Model.transform),
                    Arm = new { entry.Curl, entry.Thumb, entry.Elbow }
                }).ToArray(),
                flashlight = AddBeam(torch, "Beam", PlaceOf(torch, "Lamp"), new Beam { Angle = 40f, Inner = 10f, Candela = 620f, Range = 16f, Kelvin = 5200f, Near = 0.05f, Radius = 0.016f, Haze = 0.6f }),
                uvGlow = AddBeam(violet, "Glow", violetLamp, new Beam { Angle = 46f, Inner = 10f, Candela = 24f, Range = 5f, Tint = new Color(0.40f, 0.16f, 1f), Near = 0.05f, Radius = 0.03f, Haze = 0.8f }),
                uvReveal = reveal,
                cameraFlash = AddBeam(camera, "Burst", PlaceOf(camera, "Flash"), new Beam { Angle = 95f, Inner = 40f, Candela = 3000f, Range = 14f, Kelvin = 5600f, Near = 0.08f, Radius = 0.03f, Haze = 0.3f }),
                powder = AddPowder(Find(ToolKind.FingerprintPowder)),
                hum = AddHum(violet)
            });
            return tools;
        }

        private static GameObject AddModel(Transform group, string name)
        {
            Transform model = Models.Add(BuildPaths.Tools + "/" + name + ".fbx", group);
            Models.SetLayer(model, GameLayers.Player);
            foreach (Renderer renderer in model.GetComponentsInChildren<Renderer>(true))
            {
                // It floats close to the eye. Its shadow would be as large as the room.
                renderer.shadowCastingMode = ShadowCastingMode.Off;
            }

            return model.gameObject;
        }

        private static Vector3 PlaceOf(Transform model, string mark)
        {
            return model.InverseTransformPoint(Models.Find(model, mark, true).position);
        }

        /// <summary>The wrist of the hand that holds a tool, made from the three marks in its file.</summary>
        private static Transform AddWrist(Transform model)
        {
            Vector3 wrist = PlaceOf(model, "Grip");
            Transform item = Models.Child(model, "Wrist");
            item.SetLocalPositionAndRotation(wrist, Quaternion.LookRotation(PlaceOf(model, "Grip_F") - wrist, PlaceOf(model, "Grip_U") - wrist));
            return item;
        }

        private static Light AddBeam(Transform parent, string name, Vector3 at, Beam beam)
        {
            Transform item = Models.Child(parent, name);
            item.localPosition = at;
            HDAdditionalLightData data = item.gameObject.AddHDLight(LightType.Spot);
            var light = item.GetComponent<Light>();
            light.lightUnit = LightUnit.Candela;
            light.intensity = beam.Candela;
            light.range = beam.Range;
            light.spotAngle = beam.Angle;
            light.innerSpotAngle = beam.Angle * beam.Inner * 0.01f;
            light.useColorTemperature = beam.Kelvin > 0f;
            light.colorTemperature = beam.Kelvin > 0f ? beam.Kelvin : 6570f;
            light.color = beam.Tint ?? Color.white;
            data.shapeRadius = beam.Radius;
            data.affectsVolumetric = beam.Haze > 0f;
            data.volumetricDimmer = beam.Haze;
            data.affectSpecular = !beam.IsHidden;
            data.EnableShadows(!beam.IsHidden);
            if (!beam.IsHidden)
            {
                data.SetShadowNearPlane(beam.Near);
                data.SetShadowResolutionOverride(false);
                data.SetShadowResolutionLevel(1);
            }

            return light;
        }

        private static ParticleSystem AddPowder(Transform brush)
        {
            Transform item = Models.Child(brush, "Powder");
            item.localPosition = PlaceOf(brush, "Tip");
            var powder = item.gameObject.AddComponent<ParticleSystem>();
            ParticleSystem.MainModule main = powder.main;
            main.loop = true;
            main.startLifetime = new ParticleSystem.MinMaxCurve(0.5f, 1.2f);
            main.startSpeed = new ParticleSystem.MinMaxCurve(0.02f, 0.14f);
            main.startSize = new ParticleSystem.MinMaxCurve(0.012f, 0.036f);
            main.startRotation = new ParticleSystem.MinMaxCurve(0f, Mathf.PI * 2f);
            main.gravityModifier = 0.015f;
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.maxParticles = 160;

            ParticleSystem.EmissionModule emission = powder.emission;
            emission.enabled = false;
            emission.rateOverTime = 60f;
            ParticleSystem.ShapeModule shape = powder.shape;
            shape.shapeType = ParticleSystemShapeType.Cone;
            shape.angle = 38f;
            shape.radius = 0.012f;
            ParticleSystem.SizeOverLifetimeModule size = powder.sizeOverLifetime;
            size.enabled = true;
            size.size = new ParticleSystem.MinMaxCurve(1f, new AnimationCurve(new Keyframe(0f, 0.3f), new Keyframe(0.3f, 1f), new Keyframe(1f, 0f)));
            ParticleSystem.NoiseModule noise = powder.noise;
            noise.enabled = true;
            noise.strength = 0.05f;
            noise.frequency = 1.6f;

            var renderer = item.GetComponent<ParticleSystemRenderer>();
            renderer.sharedMaterial = BuildPaths.Load<Material>(BuildPaths.Material("PowderPuff"));
            renderer.shadowCastingMode = ShadowCastingMode.Off;
            return powder;
        }

        private static AudioSource AddHum(Transform lamp)
        {
            var hum = Models.Child(lamp, "Hum").gameObject.AddComponent<AudioSource>();
            SoundPlayer.MakeSpatial(hum, 0.4f, 4f);
            return hum;
        }

        /// <summary>How a lamp in the hand shines.</summary>
        private struct Beam
        {
            public float Angle;
            public float Inner;
            public float Candela;
            public float Range;
            public float Kelvin;
            public float Near;
            public float Radius;
            public float Haze;
            public Color? Tint;

            /// <summary>The light has no shadow and no gloss, so nobody sees it as a light.</summary>
            public bool IsHidden;
        }
    }
}
