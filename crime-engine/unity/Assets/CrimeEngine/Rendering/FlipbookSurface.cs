using UnityEngine;

namespace CrimeEngine.Rendering
{
    /// <summary>
    /// Plays an animated surface that is stored as a sheet of frames, such as raindrops running down a window. It only
    /// moves texture coordinates, so it costs nothing on the graphics card.
    /// </summary>
    [RequireComponent(typeof(Renderer))]
    public sealed class FlipbookSurface : MonoBehaviour
    {
        private static readonly int BaseMap = Shader.PropertyToID("_BaseColorMap");

        [SerializeField, Min(1)] private int columns = 8;
        [SerializeField, Min(1)] private int rows = 8;
        [SerializeField, Min(1f)] private float framesPerSecond = 24f;

        private Material _material;
        private int _frame = -1;

        private void Awake()
        {
            _material = GetComponent<Renderer>().material;
            _material.SetTextureScale(BaseMap, new Vector2(1f / columns, 1f / rows));
        }

        private void OnDestroy()
        {
            Destroy(_material);
        }

        private void Update()
        {
            int frame = (int)(Time.time * framesPerSecond) % (columns * rows);
            if (frame == _frame)
            {
                return;
            }

            _frame = frame;
            _material.SetTextureOffset(BaseMap, new Vector2((frame % columns) / (float)columns, 1f - (frame / columns + 1) / (float)rows));
        }
    }
}
