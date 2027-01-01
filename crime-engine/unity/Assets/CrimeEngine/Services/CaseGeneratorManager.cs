using System;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
using CrimeEngine.Core.Ai;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using CrimeEngine.Core.Security;
using UnityEngine;

namespace CrimeEngine.Services
{
    /// <summary>
    /// Creates, stores and reopens cases. The truth stays inside the core: this class only ever holds the public side of
    /// a case and the sealed bytes of a save.
    /// </summary>
    public sealed class CaseGeneratorManager : MonoBehaviour
    {
        [SerializeField, Tooltip("Print why the language model's lines were rejected. Can reveal parts of the solution.")]
        private bool logRejectedLines;

        private SaveStore _store;
        private CancellationTokenSource _running;
        private bool _isSaveFailing;

        /// <summary>A new or reopened case is ready to be played.</summary>
        public event Action<InvestigationSession> CaseOpened;

        /// <summary>The player returned to the menu.</summary>
        public event Action CaseLeft;

        /// <summary>The disk is full or refuses to be written to. Raised once until a save works again.</summary>
        public event Action SaveFailed;

        public InvestigationSession Session { get; private set; }

        public AiDirector Ai { get; private set; }

        public GameServer Server { get; private set; }

        public VoiceClient Voice { get; private set; }

        public bool IsBusy { get; private set; }

        /// <summary>0 to 1 while a case is being written.</summary>
        public float Progress { get; private set; }

        public SaveSummary Saved => _store.HasSave ? _store.ReadSummary() : null;

        public void Initialize(GameSettings settings)
        {
            Server = new GameServer(settings);
            Voice = new VoiceClient(Server);
            Ai = new AiDirector(new ServerAiGateway(Server));
            Ai.Diagnostic += OnDiagnostic;
            _store = new SaveStore(Path.Combine(Application.persistentDataPath, "Cases"));
        }

        /// <param name="difficulty">1 to 3.</param>
        /// <param name="category">Null lets the engine choose.</param>
        public async Task<InvestigationSession> StartNewCaseAsync(int difficulty, CrimeCategory? category)
        {
            if (IsBusy)
            {
                throw new InvalidOperationException("A case is already being created.");
            }

            IsBusy = true;
            Progress = 0f;
            _running = CancellationTokenSource.CreateLinkedTokenSource(destroyCancellationToken);
            try
            {
                await Server.CheckAsync(_running.Token);
                ulong seed = BitConverter.ToUInt64(CaseVault.CreateSecret(), 0);
                InvestigationSession session = await Ai.BeginCaseAsync(
                    seed, difficulty, category, new Progress<float>(value => Progress = value), _running.Token);
                destroyCancellationToken.ThrowIfCancellationRequested();
                Open(session);
                Save();
                return session;
            }
            finally
            {
                _running.Dispose();
                _running = null;
                IsBusy = false;
            }
        }

        /// <summary>Stops waiting for the language model. The game then writes the rest itself.</summary>
        public void SkipWaiting()
        {
            _running?.Cancel();
        }

        /// <summary>Reopens the saved case. Returns null when the file is damaged or from another computer.</summary>
        public InvestigationSession ContinueSaved()
        {
            try
            {
                InvestigationSession session = InvestigationSession.Load(_store.Read(), _store.Vault);
                Open(session);
                return session;
            }
            catch (Exception exception) when (exception is VaultException || exception is IOException || exception is UnauthorizedAccessException)
            {
                Debug.LogWarning("The saved case cannot be opened: " + exception.Message);
                return null;
            }
        }

        public void Save()
        {
            if (Session == null)
            {
                return;
            }

            try
            {
                if (Session.IsClosed)
                {
                    _store.Delete();
                    return;
                }

                var summary = new SaveSummary
                {
                    Title = Session.Dossier.Title,
                    Clock = Session.Clock.DateText + " – " + Session.Clock.ClockText,
                    TimeLeft = Session.Clock.TimeLeftText
                };
                _store.Write(Session.Save(_store.Vault), summary);
                _isSaveFailing = false;
            }
            catch (Exception exception) when (exception is IOException || exception is UnauthorizedAccessException)
            {
                // The case goes on in memory, and the next save may work again.
                Debug.LogWarning("The case cannot be saved: " + exception.Message);
                if (!_isSaveFailing)
                {
                    _isSaveFailing = true;
                    SaveFailed?.Invoke();
                }
            }
        }

        public void LeaveCase()
        {
            Save();
            Session = null;
            Voice.Forget();
            CaseLeft?.Invoke();
        }

        private void Open(InvestigationSession session)
        {
            Session = session;
            CaseOpened?.Invoke(session);
        }

        private void OnDiagnostic(string message)
        {
            if (logRejectedLines)
            {
                Debug.Log("AI: " + message);
            }
        }

        private void OnApplicationPause(bool paused)
        {
            if (paused)
            {
                Save();
            }
        }

        private void OnApplicationQuit()
        {
            Save();
        }
    }
}
