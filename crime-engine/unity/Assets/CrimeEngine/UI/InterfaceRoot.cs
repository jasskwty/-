using System.Collections.Generic;
using System.Threading.Tasks;
using CrimeEngine.Gameplay;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.InputSystem.UI;
using UnityEngine.UI;

namespace CrimeEngine.UI
{
    /// <summary>Builds the whole interface, shows the screen the game asks for and draws the curtain between places.</summary>
    public sealed class InterfaceRoot : MonoBehaviour, ICurtain
    {
        private static readonly Vector2 DesignSize = new Vector2(1920f, 1080f);

        [SerializeField] private Game game;
        [SerializeField] private InterfaceAssets assets;

        private readonly Dictionary<ScreenKind, ScreenView> _screens = new Dictionary<ScreenKind, ScreenView>();
        private CanvasScaler _scaler;
        private Curtain _curtain;
        private ScreenView _open;

        public Task CloseAsync(string caption)
        {
            return _curtain.CloseAsync(caption, destroyCancellationToken);
        }

        public Task OpenAsync()
        {
            return _curtain.OpenAsync(destroyCancellationToken);
        }

        private void Start()
        {
            Canvas canvas = gameObject.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            canvas.additionalShaderChannels = AdditionalCanvasShaderChannels.TexCoord1;
            _scaler = gameObject.AddComponent<CanvasScaler>();
            _scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            _scaler.matchWidthOrHeight = 0.5f;
            gameObject.AddComponent<GraphicRaycaster>();
            var events = new GameObject("Events", typeof(EventSystem));
            events.transform.SetParent(transform.parent, false);
            events.AddComponent<InputSystemUIInputModule>().AssignDefaultActions();

            var kit = new UiKit(assets, game);
            kit.Box(transform, "Hud").Fill().gameObject.AddComponent<Hud>().Create(kit, game);
            kit.Box(transform, "Inspection").Fill().gameObject.AddComponent<InspectionOverlay>().Create(kit, game);
            Add<MainMenuScreen>(kit, ScreenKind.MainMenu);
            Add<LoadingScreen>(kit, ScreenKind.Loading);
            Add<BriefingScreen>(kit, ScreenKind.Briefing);
            Add<CaseFileScreen>(kit, ScreenKind.CaseFile);
            Add<MapScreen>(kit, ScreenKind.Map);
            Add<EvidenceBoardUI>(kit, ScreenKind.Board);
            Add<SummonsScreen>(kit, ScreenKind.Summons);
            Add<InterviewScreen>(kit, ScreenKind.Interview);
            Add<LaboratoryScreen>(kit, ScreenKind.Laboratory);
            Add<ProsecutorScreen>(kit, ScreenKind.Prosecutor);
            Add<IndictmentScreen>(kit, ScreenKind.Indictment);
            Add<VerdictScreen>(kit, ScreenKind.Verdict);
            Add<PauseScreen>(kit, ScreenKind.Pause);
            Add<SettingsScreen>(kit, ScreenKind.Settings);
            kit.Box(transform, "Notices").Fill().gameObject.AddComponent<NoticeStack>().Create(kit, game);
            _curtain = kit.Box(transform, "Curtain").Fill().gameObject.AddComponent<Curtain>();
            _curtain.Create(kit);

            game.ScreenChanged += OnScreenChanged;
            game.Settings.Changed += ApplySettings;
            ApplySettings();
            game.Begin(this);
        }

        private void OnDestroy()
        {
            if (_scaler != null)
            {
                game.ScreenChanged -= OnScreenChanged;
                game.Settings.Changed -= ApplySettings;
            }
        }

        private void Add<T>(UiKit kit, ScreenKind kind)
            where T : ScreenView
        {
            T screen = kit.Box(transform, kind.ToString()).gameObject.AddComponent<T>();
            screen.Create(kit, game);
            _screens[kind] = screen;
        }

        private void OnScreenChanged(ScreenKind kind)
        {
            if (_open != null)
            {
                _open.Close();
            }

            _open = _screens.TryGetValue(kind, out ScreenView next) ? next : null;
            if (_open != null)
            {
                _open.Open();
            }

            EventSystem.current.SetSelectedGameObject(null);
        }

        /// <summary>A gamepad has no pointer, so something always has to be chosen while a screen is open.</summary>
        private void Update()
        {
            if (_open == null || !game.Controls.IsGamepad)
            {
                return;
            }

            GameObject chosen = EventSystem.current.currentSelectedGameObject;
            if (chosen == null || !chosen.activeInHierarchy)
            {
                foreach (UiButton button in _open.GetComponentsInChildren<UiButton>())
                {
                    if (button.IsInteractable())
                    {
                        button.Select();
                        return;
                    }
                }
            }
        }

        private void ApplySettings()
        {
            _scaler.referenceResolution = DesignSize / Mathf.Clamp(game.Settings.TextScale, 0.8f, 1.4f);
        }
    }
}
