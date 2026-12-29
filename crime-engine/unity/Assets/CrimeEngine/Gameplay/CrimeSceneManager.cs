using System;
using System.Collections.Generic;
using CrimeEngine.Audio;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using UnityEngine;

namespace CrimeEngine.Gameplay
{
    /// <summary>
    /// Puts the evidence into the room and decides, with the rules of the core, when the detective has noticed something.
    /// Photographs and evidence bags also pass through here.
    /// </summary>
    public sealed class CrimeSceneManager : MonoBehaviour
    {
        private const float SearchRadius = 4f;
        private const float AimAngle = 13f;
        private const float AimDistance = 3.4f;
        private const float MarkerDistance = 0.13f;
        private const int MarkerColumns = 5;
        private const int MarkerRows = 4;

        private static readonly int BaseMapTransform = Shader.PropertyToID("_BaseColorMap_ST");

        [SerializeField] private EvidenceLibrary library;

        private readonly List<EvidenceObject> _items = new List<EvidenceObject>();
        private InvestigationSession _session;
        private DetectiveController _detective;
        private Toolbelt _tools;
        private SoundPlayer _sound;
        private int _markers;

        /// <summary>The detective has just noticed an item.</summary>
        public event Action<EvidenceView> Found;

        /// <summary>A photograph or a bag was refused or done. The text is ready to show.</summary>
        public event Action<ActionResult> Handled;

        /// <summary>0 to 1: how far the item in view is from being noticed.</summary>
        public float Attention { get; private set; }

        /// <summary>0 to 1: how close the detective is to something not found yet. The music listens to it.</summary>
        public float Proximity { get; private set; }

        public bool IsSearching { get; set; }

        public void Initialize(DetectiveController detective, Toolbelt tools, SoundPlayer sound)
        {
            _detective = detective;
            _tools = tools;
            _sound = sound;
            _tools.Used += OnToolUsed;
        }

        /// <summary>Lays out the evidence of a location.</summary>
        public void Populate(InvestigationSession session, Place place, string locationId)
        {
            Clear();
            _session = session;
            foreach (EvidencePlacement placement in session.Scene.Placements(locationId))
            {
                bool isGone = placement.IsCollected && !EvidenceModels.StaysInPlace(placement.ModelId);
                if (isGone)
                {
                    continue;
                }

                if (!place.TryFindPoint(placement.Anchor, placement.Slot, out Place.EvidencePoint point))
                {
                    Debug.LogError(place.Environment + " has no evidence point " + placement.Anchor + " " + placement.Slot + ".");
                    continue;
                }

                EvidenceObject item = Create(placement, point);
                _items.Add(item);
                if (placement.IsDiscovered)
                {
                    Mark(item, session.Scene.FindEvidence(placement.EvidenceId));
                }
            }
        }

        public void Clear()
        {
            foreach (EvidenceObject item in _items)
            {
                item.RemoveMarker();
                Destroy(item.gameObject);
            }

            _items.Clear();
            _session = null;
            _markers = 0;
            Attention = 0f;
            Proximity = 0f;
        }

        /// <summary>Takes pictures of an item where it lies.</summary>
        public void Photograph(EvidenceObject item)
        {
            _tools.Flash();
            Handled?.Invoke(item == null
                ? ActionResult.Refused("لا يوجد دليل داخل إطار الصورة.")
                : _session.Scene.Photograph(item.EvidenceId));
        }

        /// <summary>Seals an item in a bag.</summary>
        public void Collect(EvidenceObject item)
        {
            if (item == null)
            {
                Handled?.Invoke(ActionResult.Refused("وجّه النظر إلى الدليل المراد تحريزه."));
                return;
            }

            ActionResult result = _session.Scene.Collect(item.EvidenceId);
            _sound.PlayAt(SoundId.BagSeal, item.Center);
            if (!EvidenceModels.StaysInPlace(item.ModelId))
            {
                _items.Remove(item);
                item.RemoveMarker();
                Destroy(item.gameObject);
            }

            Handled?.Invoke(result);
        }

        /// <summary>A model of an item for a look outside its scene, for example from the case file.</summary>
        public EvidenceObject CreateCopy(string modelId)
        {
            GameObject instance = Instantiate(library.Find(modelId));
            var item = instance.AddComponent<EvidenceObject>();
            item.Prepare();
            return item;
        }

        private static void SetLayer(Transform root, int layer)
        {
            root.gameObject.layer = layer;
            foreach (Transform child in root)
            {
                SetLayer(child, layer);
            }
        }

        private EvidenceObject Create(EvidencePlacement placement, Place.EvidencePoint point)
        {
            bool isOutside = point.Outside != null && EvidenceModels.IsSurfaceTrace(placement.ModelId);
            Transform spot = isOutside ? point.Outside : point.Point;
            GameObject instance = Instantiate(library.Find(placement.ModelId, placement.Anchor), spot);

            // Loose things never lie exactly parallel to the furniture. Fixed ones do.
            bool isLoose = !EvidenceModels.StaysInPlace(placement.ModelId) && Vector3.Dot(spot.up, Vector3.up) > 0.7f;
            int spread = Spread(placement.Anchor);
            float turn = isLoose ? new System.Random(placement.VariationSeed).Next(-spread, spread + 1) : 0f;
            instance.transform.SetLocalPositionAndRotation(Vector3.zero, Quaternion.Euler(0f, turn, 0f));
            if (placement.ModelId != EvidenceModels.CargoCrate)
            {
                SetLayer(instance.transform, GameLayers.Evidence);
            }

            var item = instance.AddComponent<EvidenceObject>();
            item.Place(placement, isOutside ? null : point.Cover);
            return item;
        }

        /// <summary>How far a thing may be turned in its spot, in degrees. A drawer leaves less room than a floor.</summary>
        private static int Spread(AnchorKind anchor)
        {
            switch (anchor)
            {
                case AnchorKind.Drawer:
                case AnchorKind.Safe:
                    return 4;
                case AnchorKind.Cabinet:
                case AnchorKind.Shelf:
                    return 6;
                case AnchorKind.DeskTop:
                case AnchorKind.Computer:
                case AnchorKind.Counter:
                    return 10;
                default:
                    return 28;
            }
        }

        private void Mark(EvidenceObject item, EvidenceView view)
        {
            GameObject marker = null;
            if (Vector3.Dot(item.Normal, Vector3.up) > 0.7f && item.IsUncovered && item.Anchor != AnchorKind.Drawer)
            {
                Transform anchor = item.transform;
                Vector3 side = Vector3.ProjectOnPlane(_detective.transform.right, Vector3.up).normalized;
                Vector3 position = item.Center + side * (item.Radius + MarkerDistance);
                position.y = anchor.position.y;
                marker = Instantiate(library.marker, position, Quaternion.LookRotation(Flat(_detective.EyePosition - position)));
                Number(marker, _markers++);
            }

            item.MarkDiscovered(view.Name, marker);
        }

        /// <summary>The numbers are on one sheet, five in a row.</summary>
        private static void Number(GameObject marker, int index)
        {
            index %= MarkerColumns * MarkerRows;
            var tile = new Vector4(
                1f / MarkerColumns, 1f / MarkerRows, index % MarkerColumns / (float)MarkerColumns, 1f - (index / MarkerColumns + 1) / (float)MarkerRows);
            var block = new MaterialPropertyBlock();
            block.SetVector(BaseMapTransform, tile);
            foreach (Renderer part in marker.GetComponentsInChildren<Renderer>())
            {
                part.SetPropertyBlock(block);
            }
        }

        private static Vector3 Flat(Vector3 direction)
        {
            return new Vector3(direction.x, 0f, direction.z).normalized;
        }

        private void Update()
        {
            Attention = 0f;
            float proximity = 0f;
            if (_session == null || !IsSearching || _session.IsClosed)
            {
                Proximity = Mathf.MoveTowards(Proximity, 0f, Time.deltaTime);
                return;
            }

            EvidenceObject noticed = null;
            foreach (EvidenceObject item in _items)
            {
                float distance = Vector3.Distance(_detective.EyePosition, item.Center);
                if (item.IsDiscovered || distance > SearchRadius)
                {
                    continue;
                }

                proximity = Mathf.Max(proximity, 1f - distance / SearchRadius);
                float visibility = DiscoveryRules.Visibility(item.Method, item.Anchor, Probe(item, distance));
                float seconds = Mathf.Max(0.05f, DiscoveryRules.DwellSeconds(item.Method));
                if (item.Attend(visibility * Time.deltaTime / seconds, Time.deltaTime))
                {
                    noticed = item;
                }

                if (visibility > 0f)
                {
                    Attention = Mathf.Max(Attention, item.Attention);
                }
            }

            Proximity = Mathf.MoveTowards(Proximity, proximity, Time.deltaTime * 0.5f);
            if (noticed != null)
            {
                Notice(noticed);
            }
        }

        private void Notice(EvidenceObject item)
        {
            _session.Scene.Discover(item.EvidenceId);
            EvidenceView view = _session.Scene.FindEvidence(item.EvidenceId);
            Mark(item, view);
            Found?.Invoke(view);
        }

        private DiscoveryProbe Probe(EvidenceObject item, float distance)
        {
            Vector3 eye = _detective.EyePosition;
            Vector3 toItem = item.Center - eye;
            Vector3 light = (item.Center - _tools.LightPosition).normalized;
            return new DiscoveryProbe
            {
                Tool = _tools.Effective,
                Distance = distance,
                ViewAngle = Vector3.Angle(_detective.LookRotation * Vector3.forward, toItem),
                LightAngle = Mathf.Asin(Mathf.Clamp01(Mathf.Abs(Vector3.Dot(light, item.Normal)))) * Mathf.Rad2Deg,
                HasLineOfSight = CanSee(item, eye),
                IsUncovered = item.IsUncovered
            };
        }

        private static bool CanSee(EvidenceObject item, Vector3 eye)
        {
            // The point is lifted a little, or the surface below a flat trace would hide it.
            Vector3 target = item.Center + item.Normal * 0.015f;
            return !Physics.Linecast(eye, target, out RaycastHit hit, GameLayers.SolidMask, QueryTriggerInteraction.Ignore)
                   || hit.collider.transform.IsChildOf(item.transform)
                   || (hit.point - target).sqrMagnitude < 0.0009f;
        }

        private EvidenceObject Aim()
        {
            Vector3 eye = _detective.EyePosition;
            Vector3 forward = _detective.LookRotation * Vector3.forward;
            EvidenceObject best = null;
            float bestAngle = AimAngle;
            foreach (EvidenceObject item in _items)
            {
                float angle = Vector3.Angle(forward, item.Center - eye);
                if (item.IsAvailable && angle < bestAngle && Vector3.Distance(eye, item.Center) < AimDistance && CanSee(item, eye))
                {
                    best = item;
                    bestAngle = angle;
                }
            }

            return best;
        }

        private void OnToolUsed(ToolKind tool)
        {
            if (_session == null || _session.IsClosed)
            {
                return;
            }

            if (tool == ToolKind.Camera)
            {
                Photograph(Aim());
            }
            else if (tool == ToolKind.EvidenceBag)
            {
                Collect(Aim());
            }
        }

        private void OnDestroy()
        {
            if (_tools != null)
            {
                _tools.Used -= OnToolUsed;
            }
        }
    }
}
