using System.Threading.Tasks;

namespace CrimeEngine.Gameplay
{
    public enum NoticeKind
    {
        Info,
        Clue,
        Success,
        Warning
    }

    /// <summary>A short message at the edge of the screen.</summary>
    public readonly struct Notice
    {
        public Notice(NoticeKind kind, string title, string text)
        {
            Kind = kind;
            Title = title;
            Text = text;
        }

        public NoticeKind Kind { get; }

        public string Title { get; }

        public string Text { get; }
    }

    /// <summary>The black screen between two places. The interface provides it.</summary>
    public interface ICurtain
    {
        Task CloseAsync(string caption);

        Task OpenAsync();
    }
}
