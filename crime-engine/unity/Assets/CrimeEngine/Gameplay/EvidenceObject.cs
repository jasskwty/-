using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using UnityEngine;

namespace CrimeEngine.Gameplay
{
    /// <summary>
    /// An item of evidence lying in the room. Until it has been noticed it does not even know its own name.
    /// </summary>
    public sealed class EvidenceObject : Interactable
    {
        private const float ForgetSpeed = 0.35f;

        private static readonly int BaseColor = Shader.PropertyToID("_BaseColor");

        private Renderer[] _renderers;
        private Openable _cover;
        private MaterialPropertyBlock _block;
        private GameObject _marker;
        private Bounds _localBounds;
        private Color _tint;

        public string EvidenceId { get; private set; }

        public string ModelId { get; private set; }

        public AnchorKind Anchor { get; private set; }

        public DiscoveryMethod Method { get; private set; }

        public bool IsDiscovered { get; private set; }

        /// <summary>Set once it is discovered.</summary>
        public string Title { get; private set; }

        /// <summary>0 to 1. How far the detective is from noticing it.</summary>
        public float Attention { get; private set; }

        /// <summary>The spot on the item that tells something. Null when any side will do.</summary>
        public Transform Detail { get; private set; }

        public bool StaysInPlace => EvidenceModels.StaysInPlace(ModelId) || EvidenceModels.IsSurfaceTrace(ModelId);

        public bool IsUncovered => _cover == null || _cover.IsUncovered;

        public Vector3 Center => transform.TransformPoint(_localBounds.center);

        /// <summary>Half of the longest diagonal, in metres.</summary>
        public float Radius => _localBounds.extents.magnitude;

        /// <summary>Away from the surface it lies on.</summary>
        public Vector3 Normal => transform.up;

        public override string Prompt => "فحص " + Title;

        public override bool IsAvailable => IsDiscovered && IsUncovered;

        public override Vector3 HandPoint => Center;

        public override void Use(Game game)
        {
            game.Inspect(this);
        }

        public void Place(EvidencePlacement placement, Openable cover)
        {
            EvidenceId = placement.EvidenceId;
            ModelId = placement.ModelId;
            Anchor = placement.Anchor;
            Method = placement.Discovery;
            _cover = cover;
            Prepare();
            if (Method == DiscoveryMethod.FingerprintPowder)
            {
                _tint = _renderers[0].sharedMaterial.GetColor(BaseColor);
                ShowPowder(0f);
            }
        }

        /// <summary>Measures the model and finds its marks. Models shown outside a scene only need this.</summary>
        public void Prepare()
        {
            _renderers = GetComponentsInChildren<Renderer>();
            Detail = transform.Find("Detail");
            Matrix4x4 toLocal = transform.worldToLocalMatrix;
            for (int i = 0; i < _renderers.Length; i++)
            {
                Bounds bounds = Transform(_renderers[i].localBounds, toLocal * _renderers[i].transform.localToWorldMatrix);
                if (i == 0)
                {
                    _localBounds = bounds;
                }
                else
                {
                    _localBounds.Encapsulate(bounds);
                }
            }
        }

        public void MarkDiscovered(string title, GameObject marker)
        {
            IsDiscovered = true;
            Title = title;
            Attention = 1f;
            _marker = marker;
            if (Method == DiscoveryMethod.FingerprintPowder)
            {
                ShowPowder(1f);
            }
        }

        /// <summary>Adds attention, or lets it fade when nothing is added.</summary>
        /// <param name="amount">Share of the full attention gained in this frame.</param>
        /// <param name="deltaTime">Seconds since the last frame.</param>
        /// <returns>True when the detective has seen enough.</returns>
        public bool Attend(float amount, float deltaTime)
        {
            Attention = amount > 0f ? Mathf.Min(1f, Attention + amount) : Mathf.Max(0f, Attention - ForgetSpeed * deltaTime);
            if (Method == DiscoveryMethod.FingerprintPowder)
            {
                ShowPowder(Attention);
            }

            return Attention >= 1f;
        }

        /// <summary>Takes the marker away with the item.</summary>
        public void RemoveMarker()
        {
            Destroy(_marker);
        }

        /// <summary>A print shows as far as the powder has settled on it.</summary>
        private void ShowPowder(float amount)
        {
            _block ??= new MaterialPropertyBlock();
            _block.SetColor(BaseColor, new Color(_tint.r, _tint.g, _tint.b, _tint.a * amount));
            foreach (Renderer part in _renderers)
            {
                part.SetPropertyBlock(_block);
            }
        }

        private static Bounds Transform(Bounds bounds, Matrix4x4 matrix)
        {
            var result = new Bounds(matrix.MultiplyPoint3x4(bounds.center), Vector3.zero);
            for (int corner = 0; corner < 8; corner++)
            {
                Vector3 offset = Vector3.Scale(bounds.extents, new Vector3((corner & 1) * 2 - 1, (corner >> 1 & 1) * 2 - 1, (corner >> 2) * 2 - 1));
                result.Encapsulate(matrix.MultiplyPoint3x4(bounds.center + offset));
            }

            return result;
        }
    }
}
