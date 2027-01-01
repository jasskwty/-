using System.Threading;
using System.Threading.Tasks;
using TMPro;
using UnityEngine;

namespace CrimeEngine.UI
{
    /// <summary>The black screen between two places.</summary>
    public sealed class Curtain : MonoBehaviour
    {
        private const float CloseSeconds = 0.45f;
        private const float OpenSeconds = 0.8f;
        private const float CaptionSeconds = 0.9f;

        private CanvasGroup _group;
        private TMP_Text _caption;
        private int _orders;

        public void Create(UiKit kit)
        {
            _group = gameObject.AddComponent<CanvasGroup>();
            kit.Panel(transform, "Black", Color.black, null).Rect().Fill();
            _caption = kit.Label(transform, string.Empty, TextStyle.Title, Theme.Dim, TextAlignmentOptions.Center);
            _caption.Rect().Fill();
            _group.alpha = 1f;
        }

        public async Task CloseAsync(string caption, CancellationToken token)
        {
            _group.blocksRaycasts = true;
            _caption.Write(caption);
            await FadeAsync(1f, CloseSeconds, token);
            if (!string.IsNullOrEmpty(caption))
            {
                await Awaitable.WaitForSecondsAsync(CaptionSeconds, token);
            }
        }

        public async Task OpenAsync(CancellationToken token)
        {
            if (await FadeAsync(0f, OpenSeconds, token))
            {
                _group.blocksRaycasts = false;
            }
        }

        /// <summary>
        /// The player can already leave again while the curtain is still opening. Only the last order counts then, or both
        /// would pull at it forever.
        /// </summary>
        /// <returns>False when another order has taken over.</returns>
        private async Task<bool> FadeAsync(float target, float seconds, CancellationToken token)
        {
            int order = ++_orders;
            while (order == _orders && !Mathf.Approximately(_group.alpha, target))
            {
                _group.alpha = Mathf.MoveTowards(_group.alpha, target, Time.unscaledDeltaTime / seconds);
                await Awaitable.NextFrameAsync(token);
            }

            return order == _orders;
        }
    }
}
