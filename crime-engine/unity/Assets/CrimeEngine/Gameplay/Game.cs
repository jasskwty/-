using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using CrimeEngine.Audio;
using CrimeEngine.Core.Generation;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using CrimeEngine.Rendering;
using CrimeEngine.Services;
using UnityEngine;

namespace CrimeEngine.Gameplay
{
    public enum GameMode
    {
        Menu,

        /// <summary>Between two places, behind the curtain.</summary>
        Traveling,

        /// <summary>Walking through a place.</summary>
        Field,
        Inspecting,
        Interviewing
    }

    /// <summary>
    /// Creates the connections between all systems and knows which of them may act. The systems do not know each other's
    /// state, and the interface only talks to this class and to the systems it exposes.
    /// </summary>
    [DefaultExecutionOrder(-100)]
    public sealed class Game : MonoBehaviour
    {
        [Header("Case")]
        [SerializeField] private CaseGeneratorManager cases;
        [SerializeField] private CrimeSceneManager crimeScene;
        [SerializeField] private InterrogationSystem interrogation;
        [SerializeField] private ForensicsLabSystem laboratory;
        [SerializeField] private ProsecutorSystem prosecutor;

        [Header("Field")]
        [SerializeField] private DetectiveController detective;
        [SerializeField] private Toolbelt tools;
        [SerializeField] private Interactor interactor;
        [SerializeField] private InspectionStage inspection;
        [SerializeField] private TimeFlow time;
        [SerializeField] private PlaceLoader places;

        [Header("Picture and sound")]
        [SerializeField] private CinematicCamera view;
        [SerializeField] private ScreenMood mood;
        [SerializeField] private GraphicsDirector graphics;
        [SerializeField] private FrameRateGovernor governor;
        [SerializeField] private SoundPlayer sound;
        [SerializeField] private AdaptiveMusic music;
        [SerializeField] private TensionPulse pulse;
        [SerializeField] private RoomReverb reverb;

        private readonly Queue<Notice> _held = new Queue<Notice>();
        private ICurtain _curtain;
        private ScreenKind _screenBelowSettings;
        private int _shownMinute = int.MinValue;
        private bool _isTyping;

        public event Action<GameMode> ModeChanged;

        public event Action<ScreenKind> ScreenChanged;

        public event Action<Notice> Noticed;

        public GameSettings Settings { get; private set; }

        public GameControls Controls { get; private set; }

        public GameMode Mode { get; private set; } = GameMode.Traveling;

        public ScreenKind Screen { get; private set; }

        public CaseGeneratorManager Cases => cases;

        public InvestigationSession Session => cases.Session;

        public CrimeSceneManager CrimeScene => crimeScene;

        public InterrogationSystem Interrogation => interrogation;

        public ForensicsLabSystem Laboratory => laboratory;

        public ProsecutorSystem Prosecutor => prosecutor;

        public Toolbelt Tools => tools;

        public Interactor Interactor => interactor;

        public InspectionStage Inspection => inspection;

        public TimeFlow Time => time;

        public SoundPlayer Sound => sound;

        public GraphicsDirector Graphics => graphics;

        public FrameRateGovernor Governor => governor;

        /// <summary>Set while a text field has the keyboard, so that letters do not open screens.</summary>
        public bool IsTyping
        {
            get => _isTyping;
            set
            {
                _isTyping = value;
                UpdateControl();
            }
        }

        /// <summary>Starts the game behind the curtain. The interface calls it once it can draw.</summary>
        public void Begin(ICurtain curtain)
        {
            _curtain = curtain;
            Watch(OpenMenuAsync());
        }

        public void StartCase(int difficulty, CrimeCategory? category)
        {
            Watch(StartCaseAsync(difficulty, category));
        }

        public void ContinueCase()
        {
            Watch(ContinueCaseAsync());
        }

        /// <summary>Saves the case and returns to the menu.</summary>
        public void LeaveCase()
        {
            Watch(LeaveCaseAsync());
        }

        public void Travel(string locationId)
        {
            Watch(TravelAsync(locationId));
        }

        public void Interrogate(string characterId)
        {
            Watch(InterrogateAsync(characterId));
        }

        public void LeaveInterview()
        {
            Watch(LeaveInterviewAsync());
        }

        /// <summary>Runs a task that belongs to the interface and reports what goes wrong in it.</summary>
        public async void Watch(Task task)
        {
            try
            {
                await task;
            }
            catch (OperationCanceledException)
            {
                // The game is closing or the player moved on.
            }
            catch (Exception exception)
            {
                Debug.LogException(exception);
            }
        }

        public void OpenScreen(ScreenKind screen)
        {
            if (screen == Screen)
            {
                return;
            }

            if (screen == ScreenKind.Settings)
            {
                _screenBelowSettings = Screen;
            }

            if (Mode == GameMode.Inspecting && screen != ScreenKind.None)
            {
                CloseInspection();
            }

            Screen = screen;
            UpdateControl();
            ScreenChanged?.Invoke(screen);
        }

        /// <summary>Closes the open screen and returns to what was below it.</summary>
        public void CloseScreen()
        {
            if (Screen == ScreenKind.Settings)
            {
                OpenScreen(_screenBelowSettings);
            }
            else
            {
                OpenScreen(Mode == GameMode.Interviewing ? ScreenKind.Interview : ScreenKind.None);
            }
        }

        public void Inspect(EvidenceObject item)
        {
            if (Mode == GameMode.Field)
            {
                BeginInspection(item, Session.Scene.FindEvidence(item.EvidenceId), true);
            }
        }

        /// <summary>Takes a sealed item out of its bag for another look.</summary>
        public void InspectFromFile(EvidenceView evidence)
        {
            if (Mode == GameMode.Field && !evidence.IsRecord)
            {
                CloseScreen();
                BeginInspection(crimeScene.CreateCopy(evidence.ModelId), evidence, false);
            }
        }

        public void CloseInspection()
        {
            if (Mode == GameMode.Inspecting)
            {
                inspection.Close();
                view.Follow(detective, 0.45f);
                SetMode(GameMode.Field);
            }
        }

        public VerdictReport Indict(Indictment indictment)
        {
            VerdictReport verdict = Session.Court.Indict(indictment);
            sound.Play(SoundId.GavelHit);
            OpenScreen(ScreenKind.Verdict);
            return verdict;
        }

        public void Notify(NoticeKind kind, string title, string text)
        {
            var notice = new Notice(kind, title, text);
            bool isHeld = Mode == GameMode.Traveling || interrogation.Phase == InterviewPhase.Thinking || interrogation.Phase == InterviewPhase.Answering;
            if (isHeld)
            {
                _held.Enqueue(notice);
            }
            else
            {
                Noticed?.Invoke(notice);
            }
        }

        public void Quit()
        {
            cases.Save();
            Application.Quit();
        }

        private static bool IsReading(ScreenKind screen)
        {
            return screen == ScreenKind.CaseFile || screen == ScreenKind.Map || screen == ScreenKind.Board;
        }

        private void Awake()
        {
            Settings = GameSettings.Load();
            Controls = new GameControls();
            Physics.IgnoreLayerCollision(GameLayers.Player, GameLayers.Evidence, true);

            mood.Initialize(Settings);
            graphics.Initialize(Settings);
            governor.Initialize(graphics);
            view.Initialize(mood);
            sound.Initialize(Settings);
            music.Initialize(Settings);
            pulse.Initialize(sound);
            cases.Initialize(Settings);
            detective.Initialize(Controls, Settings, sound);
            tools.Initialize(Controls, detective, sound, mood);
            interactor.Initialize(detective);
            inspection.Initialize(Controls, detective, sound);
            crimeScene.Initialize(detective, tools, sound);
            interrogation.Initialize(cases, view, mood, music, pulse, Settings, Controls);
            laboratory.Initialize(sound);
            prosecutor.Initialize(cases, sound);

            graphics.Changed += OnGraphicsChanged;
            cases.CaseOpened += OnCaseOpened;
            cases.CaseLeft += OnCaseLeft;
            cases.SaveFailed += OnSaveFailed;
            crimeScene.Found += OnEvidenceFound;
            crimeScene.Handled += OnEvidenceHandled;
            inspection.Examined += OnExamined;
            interrogation.PhaseChanged += OnInterviewPhase;
            interrogation.TurnFinished += OnTurnFinished;
            detective.gameObject.SetActive(false);
        }

        private void OnDestroy()
        {
            Controls.Dispose();
        }

        private void Update()
        {
            ReadScreenKeys();
            if (Mode == GameMode.Field && Screen == ScreenKind.None)
            {
                if (interactor.Focus != null && Controls.Interact.WasPressedThisFrame())
                {
                    Use(interactor.Focus);
                }

                music.Tension = crimeScene.Proximity * 0.75f;
            }
            else if (Mode == GameMode.Inspecting)
            {
                ReadInspectionKeys();
            }

            if (Session != null && places.Current != null && _shownMinute != time.Shown.Minutes)
            {
                _shownMinute = time.Shown.Minutes;
                places.Current.ApplyTime(time.ShownHour);
            }
        }

        private void ReadScreenKeys()
        {
            if (Mode == GameMode.Traveling)
            {
                return;
            }

            if (Controls.Back.WasPressedThisFrame())
            {
                GoBack();
            }
            else if (Mode == GameMode.Field && (Screen == ScreenKind.None || IsReading(Screen)))
            {
                Toggle(Controls.CaseFile, ScreenKind.CaseFile);
                Toggle(Controls.Board, ScreenKind.Board);
                Toggle(Controls.Map, ScreenKind.Map);
            }
        }

        private void Toggle(UnityEngine.InputSystem.InputAction key, ScreenKind screen)
        {
            if (key.WasPressedThisFrame())
            {
                OpenScreen(Screen == screen ? ScreenKind.None : screen);
            }
        }

        private void GoBack()
        {
            switch (Screen)
            {
                case ScreenKind.MainMenu:
                case ScreenKind.Loading:
                case ScreenKind.Verdict:
                    return;
                case ScreenKind.Interview:
                    OpenScreen(ScreenKind.Pause);
                    return;
                case ScreenKind.None when Mode == GameMode.Inspecting:
                    CloseInspection();
                    return;
                case ScreenKind.None:
                    OpenScreen(ScreenKind.Pause);
                    return;
                default:
                    CloseScreen();
                    return;
            }
        }

        private void ReadInspectionKeys()
        {
            EvidenceObject item = inspection.SceneItem;
            if (Controls.Interact.WasPressedThisFrame())
            {
                CloseInspection();
            }
            else if (item != null && Controls.Photograph.WasPressedThisFrame())
            {
                PhotographInspected();
            }
            else if (item != null && Controls.Collect.WasPressedThisFrame())
            {
                CollectInspected();
            }
        }

        public void PhotographInspected()
        {
            crimeScene.Photograph(inspection.SceneItem);
            inspection.Refresh();
        }

        public void CollectInspected()
        {
            EvidenceObject item = inspection.SceneItem;
            CloseInspection();
            crimeScene.Collect(item);
        }

        private void Use(Interactable target)
        {
            if (tools.Active == ToolKind.None)
            {
                detective.Touch(target.HandPoint);
            }

            target.Use(this);
        }

        private void BeginInspection(EvidenceObject item, EvidenceView evidence, bool isBorrowed)
        {
            tools.Select(ToolKind.None);
            inspection.Open(Session, item, evidence, isBorrowed);
            view.Follow(inspection, 0.5f);
            SetMode(GameMode.Inspecting);
        }

        private async Task OpenMenuAsync()
        {
            SetMode(GameMode.Traveling);
            await _curtain.CloseAsync(string.Empty);
            await ShowMenuPlaceAsync();
            SetMode(GameMode.Menu);
            OpenScreen(ScreenKind.MainMenu);
            await _curtain.OpenAsync();
        }

        private async Task ShowMenuPlaceAsync()
        {
            Place place = await places.OpenAsync(EnvironmentKind.InterrogationRoom, destroyCancellationToken);
            place.Enter(sound, view.transform, detective.Outline, 0, true);
            place.ApplyTime(1.5f);
            place.ApplyGraphics(graphics.HasGlobalIllumination);
            reverb.Set(place.Reverb);
            detective.gameObject.SetActive(false);
            view.Follow(new MenuView(place.Views), 0f);
            music.Mood = MusicMood.Menu;
            music.Tension = 0f;
        }

        private async Task StartCaseAsync(int difficulty, CrimeCategory? category)
        {
            OpenScreen(ScreenKind.Loading);
            try
            {
                await cases.StartNewCaseAsync(difficulty, category);
            }
            catch (GenerationException)
            {
                OpenScreen(ScreenKind.MainMenu);
                Notify(NoticeKind.Warning, "تعذّر إنشاء القضية", "حاول مرة أخرى أو اختر نوعاً آخر.");
                throw;
            }

            await TransitionAsync(Session.Dossier.Title, EnterFieldAsync);

            // The player may have left again while the curtain was opening.
            if (Mode == GameMode.Field)
            {
                OpenScreen(ScreenKind.Briefing);
            }
        }

        private async Task ContinueCaseAsync()
        {
            InvestigationSession session = cases.ContinueSaved();
            if (session == null)
            {
                Notify(NoticeKind.Warning, "تعذّر فتح القضية", "ملف الحفظ تالف أو يعود إلى جهاز آخر.");
                return;
            }

            await TransitionAsync(session.Dossier.Title, EnterFieldAsync);
        }

        private async Task LeaveCaseAsync()
        {
            interrogation.Leave();
            CloseInspection();
            SetMode(GameMode.Traveling);
            OpenScreen(ScreenKind.None);
            await _curtain.CloseAsync(string.Empty);
            cases.LeaveCase();
            await ShowMenuPlaceAsync();
            SetMode(GameMode.Menu);
            OpenScreen(ScreenKind.MainMenu);
            await _curtain.OpenAsync();
        }

        private async Task TravelAsync(string locationId)
        {
            LocationView target = Session.Scene.Find(locationId);
            if (Mode != GameMode.Field || target == null || target.Id == Session.Scene.Current.Id)
            {
                return;
            }

            if (!target.IsAccessible)
            {
                sound.Play(SoundId.UiError);
                Notify(NoticeKind.Warning, target.Name, target.LockReason);
                return;
            }

            await TransitionAsync(target.Name, () =>
            {
                Session.Scene.TravelTo(locationId);
                return Session.IsClosed ? Task.FromResult(GameMode.Field) : EnterFieldAsync();
            });
        }

        private async Task InterrogateAsync(string characterId)
        {
            ActionResult allowed = Session.Interrogation.CanMeet(characterId);
            if (!allowed.Success)
            {
                sound.Play(SoundId.UiError);
                Notify(NoticeKind.Warning, "تعذّر الاستدعاء", allowed.Message);
                return;
            }

            PersonView person = Session.People.Find(characterId).Person;
            await TransitionAsync("استدعاء " + person.Name, async () =>
            {
                Interview interview = OpenInterview(characterId);
                if (interview == null)
                {
                    return GameMode.Field;
                }

                await EnterFieldAsync();
                detective.gameObject.SetActive(false);
                interrogation.Seat(Session, interview, places.Current);
                return GameMode.Interviewing;
            });
        }

        /// <summary>Returns null when the case ran out of time while the person was on the way.</summary>
        private Interview OpenInterview(string characterId)
        {
            try
            {
                return Session.Interrogation.Begin(characterId);
            }
            catch (InvalidOperationException) when (Session.IsClosed)
            {
                return null;
            }
        }

        private async Task LeaveInterviewAsync()
        {
            if (Mode != GameMode.Interviewing)
            {
                return;
            }

            await TransitionAsync(string.Empty, () =>
            {
                interrogation.Leave();
                PlaceDetective(places.Current);
                return Task.FromResult(GameMode.Field);
            });
        }

        /// <summary>Closes the curtain, changes something behind it and opens it again.</summary>
        /// <param name="caption">Shown on the curtain.</param>
        /// <param name="change">Does the work and says what the player may do afterwards.</param>
        private async Task TransitionAsync(string caption, Func<Task<GameMode>> change)
        {
            SetMode(GameMode.Traveling);
            OpenScreen(ScreenKind.None);
            await _curtain.CloseAsync(caption);
            GameMode next = await change();
            time.Snap();
            cases.Save();
            SetMode(next);
            CloseScreen();
            await _curtain.OpenAsync();
            ReleaseNotices();
            ShowVerdictIfClosed();
        }

        /// <summary>Opens the place where the case says the detective is.</summary>
        private async Task<GameMode> EnterFieldAsync()
        {
            LocationView location = Session.Scene.Current;
            crimeScene.Clear();
            Place place = await places.OpenAsync(location.Environment, destroyCancellationToken);
            place.Enter(sound, view.transform, detective.Outline, location.VariationSeed, Session.Dossier.IsRaining);
            time.Snap();
            place.ApplyTime(time.ShownHour);
            place.ApplyGraphics(graphics.HasGlobalIllumination);
            reverb.Set(place.Reverb);
            PlaceDetective(place);
            crimeScene.Populate(Session, place, location.Id);
            music.Mood = EnvironmentCatalog.IsSearchable(location.Environment) ? MusicMood.Search : MusicMood.Analysis;
            return GameMode.Field;
        }

        private void PlaceDetective(Place place)
        {
            detective.gameObject.SetActive(true);
            detective.Teleport(place.Spawn);
            view.Follow(detective, 0f);
        }

        private void SetMode(GameMode mode)
        {
            if (mode != Mode)
            {
                Mode = mode;
                ModeChanged?.Invoke(mode);
            }

            UpdateControl();
        }

        /// <summary>The one place that decides who has the keyboard, the mouse and the clock.</summary>
        private void UpdateControl()
        {
            bool isFree = Mode == GameMode.Field && Screen == ScreenKind.None;
            bool usesField = isFree || Mode == GameMode.Inspecting || Mode == GameMode.Interviewing;
            Controls.SetFieldActive(usesField && !_isTyping);
            Controls.SetScreensActive(!_isTyping);
            detective.CanMove = isFree;
            tools.CanUse = isFree;
            interactor.IsActive = isFree;
            crimeScene.IsSearching = isFree;
            time.IsRunning = isFree || Mode == GameMode.Inspecting;
            Cursor.lockState = isFree ? CursorLockMode.Locked : CursorLockMode.None;
            Cursor.visible = !isFree;
        }

        /// <summary>Shows what has been waiting. Nobody could read it behind the curtain.</summary>
        private void ReleaseNotices()
        {
            while (Mode != GameMode.Traveling && _held.Count > 0)
            {
                Noticed?.Invoke(_held.Dequeue());
            }
        }

        private void ShowVerdictIfClosed()
        {
            if (Session != null && Session.IsClosed && Mode != GameMode.Traveling)
            {
                interrogation.Leave();
                CloseInspection();
                SetMode(GameMode.Field);
                music.Mood = MusicMood.Resolution;
                OpenScreen(ScreenKind.Verdict);
            }
        }

        private void OnGraphicsChanged()
        {
            if (places.Current != null)
            {
                places.Current.ApplyGraphics(graphics.HasGlobalIllumination);
            }
        }

        private void OnCaseOpened(InvestigationSession session)
        {
            session.EventRaised += OnCaseEvent;
            time.Attach(session);
            laboratory.Attach(session);
            prosecutor.Attach(session);
            _shownMinute = int.MinValue;
            _held.Clear();
        }

        private void OnCaseLeft()
        {
            crimeScene.Clear();
            time.Attach(null);
            laboratory.Attach(null);
            prosecutor.Attach(null);
        }

        private void OnSaveFailed()
        {
            Notify(NoticeKind.Warning, "تعذّر حفظ القضية", "تحقق من المساحة الخالية في القرص. يمكنك متابعة اللعب، لكن التقدّم لن يُحفظ.");
        }

        private void OnCaseEvent(InvestigationEvent raised)
        {
            switch (raised.Kind)
            {
                case InvestigationEventKind.CaseClosed:
                    ShowVerdictIfClosed();
                    return;
                case InvestigationEventKind.EvidenceCollected:
                    return;
                case InvestigationEventKind.EvidenceDiscovered:
                case InvestigationEventKind.ContradictionFound:
                case InvestigationEventKind.StatementRevised:
                    Notify(NoticeKind.Clue, raised.Title, raised.Text);
                    return;
                case InvestigationEventKind.CustodyExpiring:
                case InvestigationEventKind.CustodyExpired:
                case InvestigationEventKind.EvidenceDestroyed:
                case InvestigationEventKind.DeadlineNear:
                case InvestigationEventKind.LawyerRequested:
                    sound.Play(SoundId.PhoneBuzz);
                    Notify(NoticeKind.Warning, raised.Title, raised.Text);
                    return;
                case InvestigationEventKind.SuspectConfessed:
                    Notify(NoticeKind.Success, raised.Title, raised.Text);
                    return;
                default:
                    sound.Play(SoundId.Notification);
                    Notify(NoticeKind.Info, raised.Title, raised.Text);
                    return;
            }
        }

        private void OnEvidenceFound(EvidenceView evidence)
        {
            sound.Play(SoundId.ClueFound);
            music.Surge(evidence.Discovery == DiscoveryMethod.NakedEye ? 0.15f : 0.4f);
        }

        private void OnEvidenceHandled(ActionResult result)
        {
            Notify(result.Success ? NoticeKind.Success : NoticeKind.Warning, null, result.Message);
        }

        private void OnExamined(EvidenceView evidence)
        {
            sound.Play(SoundId.PaperTurn);
            music.Surge(0.25f);
        }

        private void OnInterviewPhase(InterviewPhase phase)
        {
            if (phase == InterviewPhase.Listening || phase == InterviewPhase.Over)
            {
                ReleaseNotices();
            }
        }

        private void OnTurnFinished(InterviewTurn turn)
        {
            cases.Save();
            if (turn.Reaction == ReactionKind.StoryChanged || turn.Reaction == ReactionKind.Confessed)
            {
                sound.Play(SoundId.Contradiction);
            }

            ShowVerdictIfClosed();
        }
    }
}
