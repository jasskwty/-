using System;
using System.Threading;
using System.Threading.Tasks;
using CrimeEngine.Audio;
using CrimeEngine.Characters;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using CrimeEngine.Rendering;
using CrimeEngine.Services;
using UnityEngine;

namespace CrimeEngine.Gameplay
{
    public enum InterviewPhase
    {
        None,

        /// <summary>Waiting for the player to say something.</summary>
        Listening,

        /// <summary>The detective speaks or the other person looks for words.</summary>
        Thinking,
        Answering,
        Over
    }

    /// <summary>
    /// Plays an interview: it passes the player's choice to the core, and turns the answer into a voice, a face and a
    /// camera angle. It never decides what is true.
    /// </summary>
    public sealed class InterrogationSystem : MonoBehaviour
    {
        private const string DetectiveName = "المحقق";
        private const float SecondsPerLetter = 0.045f;
        private const float ShortestLine = 1.1f;
        private const float LongestLine = 6.5f;

        [SerializeField] private CharacterCast cast;

        private CaseGeneratorManager _cases;
        private CinematicCamera _camera;
        private ScreenMood _mood;
        private AdaptiveMusic _music;
        private TensionPulse _pulse;
        private GameSettings _settings;
        private GameControls _controls;
        private InvestigationSession _session;
        private Place _place;
        private CharacterActor _suspect;
        private InterviewCamera _view;
        private Transform _partner;
        private CancellationTokenSource _running;
        private float _tension;
        private bool _isSkipping;

        public event Action<InterviewPhase> PhaseChanged;

        /// <summary>Speaker and text of the line that begins now.</summary>
        public event Action<string, string> LineStarted;

        /// <summary>The exchange is over and its result may be shown.</summary>
        public event Action<InterviewTurn> TurnFinished;

        public InterviewPhase Phase { get; private set; }

        public Interview Interview { get; private set; }

        public PersonView Person { get; private set; }

        /// <summary>The statement that can be doubted or refuted now, or null.</summary>
        public string StatementOnTable { get; private set; }

        /// <summary>How the current answer is given, or null while nobody answers.</summary>
        public Performance Performance { get; private set; }

        /// <summary>0 to 1 through the line that is being spoken. Subtitles follow it.</summary>
        public float SpeechProgress => _suspect != null && _suspect.IsSpeaking ? _suspect.SpeechProgress : 1f;

        public void Initialize(
            CaseGeneratorManager cases, CinematicCamera view, ScreenMood mood, AdaptiveMusic music, TensionPulse pulse, GameSettings settings, GameControls controls)
        {
            _cases = cases;
            _camera = view;
            _mood = mood;
            _music = music;
            _pulse = pulse;
            _settings = settings;
            _controls = controls;
        }

        /// <summary>Seats the person and starts filming. The interview itself has already been opened by the core.</summary>
        public void Seat(InvestigationSession session, Interview interview, Place place)
        {
            _session = session;
            _place = place;
            Interview = interview;
            Person = session.People.Find(interview.PersonId).Person;
            StatementOnTable = null;
            _running = CancellationTokenSource.CreateLinkedTokenSource(destroyCancellationToken);

            _partner = new GameObject("Detective eyes").transform;
            _suspect = cast.Create(Person, place.SuspectSeat);
            _suspect.Take(Posture.Sitting, 0f);
            _suspect.Partner = _partner;
            _view = new InterviewCamera(place.DetectiveSeat, _suspect, _controls);
            _partner.position = _view.DetectiveEyes;
            _camera.Handheld = 0.6f;
            _camera.Follow(_view, 0f);
            _pulse.PlaceClock(place.WallClock.transform);
            _pulse.Ticked += place.WallClock.Tick;
            _pulse.IsRunning = true;
            place.WallClock.IsConducted = true;
            _music.Mood = MusicMood.Interview;
            _tension = interview.Tension;
            SetPhase(InterviewPhase.Listening);
        }

        public Task AskAsync(string questionId)
        {
            return PlayAsync(token => Task.FromResult(Interview.Ask(questionId)));
        }

        /// <summary>Says something in the player's own words.</summary>
        public Task SayAsync(string typed)
        {
            return string.IsNullOrWhiteSpace(typed)
                ? Task.CompletedTask
                : PlayAsync(token => _cases.Ai.AskFreelyAsync(_session, Interview, typed, token));
        }

        public Task MakeAsync(InterviewMove move)
        {
            return PlayAsync(token => Task.FromResult(Interview.Make(move)));
        }

        /// <summary>Holds an item or somebody else's words against the statement on the table.</summary>
        public Task AccuseAsync(string sourceId)
        {
            return StatementOnTable == null ? Task.CompletedTask : PlayAsync(token => Task.FromResult(Interview.Accuse(sourceId)));
        }

        /// <summary>Returns to something the person said earlier.</summary>
        public Task RevisitAsync(string statementId)
        {
            return PlayAsync(token => Task.FromResult(Interview.Revisit(statementId)));
        }

        /// <summary>Jumps to the end of the running line.</summary>
        public void Skip()
        {
            _isSkipping = true;
        }

        /// <summary>Ends the interview and clears the room.</summary>
        public void Leave()
        {
            if (Interview == null)
            {
                return;
            }

            _running.Cancel();
            _running.Dispose();
            _running = null;
            _session.Interrogation.End();
            Destroy(_suspect.gameObject);
            Destroy(_partner.gameObject);
            _suspect = null;
            Interview = null;
            Performance = null;
            _pulse.IsRunning = false;
            _pulse.Ticked -= _place.WallClock.Tick;
            _place.WallClock.IsConducted = false;
            _mood.Tension = 0f;
            _music.Tension = 0f;
            _place.SetUnrest(0f);
            _camera.Handheld = 0.35f;
            SetPhase(InterviewPhase.None);
        }

        private static float ReadingSeconds(string text)
        {
            return Mathf.Clamp(text.Length * SecondsPerLetter, ShortestLine, LongestLine);
        }

        private async Task PlayAsync(Func<CancellationToken, Task<InterviewTurn>> act)
        {
            if (Phase != InterviewPhase.Listening || Interview.IsOver || _session.IsClosed)
            {
                return;
            }

            CancellationToken token = _running.Token;
            SetPhase(InterviewPhase.Thinking);
            try
            {
                InterviewTurn turn = await act(token);
                token.ThrowIfCancellationRequested();
                await PerformAsync(turn, token);
                StatementOnTable = turn.StatementId;
                TurnFinished?.Invoke(turn);
                bool isOver = turn.EndsInterview || Interview.IsOver || _session.IsClosed;
                SetPhase(isOver ? InterviewPhase.Over : InterviewPhase.Listening);
            }
            catch (OperationCanceledException)
            {
                // The player left the room in the middle of a line.
            }
            catch (InvalidOperationException) when (_session.IsClosed)
            {
                // The deadline passed while the question was being asked. The verdict screen takes over.
            }
        }

        private async Task PerformAsync(InterviewTurn turn, CancellationToken token)
        {
            _isSkipping = false;
            Task<Reply> reply = PrepareReplyAsync(turn, token);
            if (!string.IsNullOrEmpty(turn.DetectiveLine))
            {
                LineStarted?.Invoke(DetectiveName, turn.DetectiveLine);
                await WaitAsync(ReadingSeconds(turn.DetectiveLine), token);
            }

            Reply spoken = await reply;
            token.ThrowIfCancellationRequested();
            _isSkipping = false;
            ChooseShot(turn);
            _suspect.React(turn.Performance);
            Performance = turn.Performance;
            LineStarted?.Invoke(Person.Name, spoken.Text);
            _suspect.Speak(spoken.Text, spoken.Line, Person.Voice.Rate, _settings.VoiceVolume);
            SetPhase(InterviewPhase.Answering);
            while (_suspect.IsSpeaking && !_isSkipping)
            {
                await Awaitable.NextFrameAsync(token);
            }

            _suspect.StopSpeaking();
            await WaitAsync(0.35f, token);
            Performance = null;
            if (turn.Reaction == ReactionKind.Confessed)
            {
                // The confession is signed at once, before the lawyer or second thoughts arrive.
                _suspect.Take(Posture.Writing, 1.6f);
                _view.Cut(InterviewCamera.Shot.Profile, 6f);
                await WaitAsync(4f, token);
            }
        }

        /// <summary>The wording and the voice are fetched while the detective is still talking.</summary>
        private async Task<Reply> PrepareReplyAsync(InterviewTurn turn, CancellationToken token)
        {
            string text = await _cases.Ai.VoiceAsync(_session, Interview, turn, token);
            SpokenLine line = await _cases.Voice.SpeakAsync(Person, text, turn.Performance.Tone, token);
            return new Reply { Text = text, Line = line };
        }

        private async Task WaitAsync(float seconds, CancellationToken token)
        {
            float end = Time.time + seconds;
            while (Time.time < end && !_isSkipping)
            {
                await Awaitable.NextFrameAsync(token);
            }
        }

        private void ChooseShot(InterviewTurn turn)
        {
            switch (turn.Reaction)
            {
                case ReactionKind.StoryChanged:
                case ReactionKind.Rattled:
                    _view.Cut(InterviewCamera.Shot.Close, 7f);
                    _camera.Shake(0.12f);
                    _music.Surge(0.5f);
                    break;
                case ReactionKind.Confessed:
                    _view.Cut(InterviewCamera.Shot.Close, 14f);
                    _music.Surge(0.7f);
                    break;
                case ReactionKind.Offended:
                case ReactionKind.AskedForLawyer:
                case ReactionKind.LeftTheRoom:
                    _view.Cut(InterviewCamera.Shot.Low, 6f);
                    break;
                case ReactionKind.HeldFirm when turn.Performance.GazeAversion > 0.45f:
                    _view.Cut(InterviewCamera.Shot.Profile, 5f);
                    break;
            }
        }

        private void Update()
        {
            if (Interview == null)
            {
                return;
            }

            _tension = Mathf.MoveTowards(_tension, Interview.Tension, Time.deltaTime * 0.22f);
            _view.Tension = _tension;
            _view.CanLook = _controls.Focus.IsPressed();
            _mood.Tension = _tension;
            _music.Tension = _tension;
            _pulse.Tension = _tension;
            _place.SetUnrest(_tension);
        }

        private void SetPhase(InterviewPhase phase)
        {
            Phase = phase;
            PhaseChanged?.Invoke(phase);
        }

        private struct Reply
        {
            public string Text;
            public SpokenLine Line;
        }
    }
}
