using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using CrimeEngine.Gameplay;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace CrimeEngine.UI
{
    /// <summary>
    /// The table in the interrogation room: what can be asked, what can be shown, and how the detective answers a face.
    /// </summary>
    public sealed class InterviewScreen : ScreenView
    {
        private const int Questions = 0;
        private const int Evidence = 1;
        private const int Sayings = 2;
        private const float GestureSeconds = 2f;
        private const float NoteSeconds = 9f;

        private static readonly Dictionary<InterviewMove, string> Moves = new Dictionary<InterviewMove, string>
        {
            [InterviewMove.Believe] = "تصديق",
            [InterviewMove.Doubt] = "تشكيك",
            [InterviewMove.Silence] = "صمت",
            [InterviewMove.Empathize] = "تعاطف",
            [InterviewMove.Pressure] = "ضغط",
            [InterviewMove.ReadRights] = "تلاوة الحقوق"
        };

        private readonly Dictionary<InterviewMove, UiButton> _moves = new Dictionary<InterviewMove, UiButton>();
        private CanvasGroup _controls;
        private TMP_Text _name;
        private TMP_Text _demeanour;
        private Image _tension;
        private TMP_Text _clock;
        private TMP_Text _speaker;
        private TMP_Text _line;
        private TMP_Text _gesture;
        private Image _noteCard;
        private TMP_Text _note;
        private Image _tableCard;
        private TMP_Text _table;
        private TabRow _tabs;
        private SelectionList<InterviewQuestion> _questions;
        private SelectionList<EvidenceView> _evidence;
        private SelectionList<StatementView> _sayings;
        private UiButton _primary;
        private UiButton _confront;
        private ArabicInput _input;
        private UiButton _leave;
        private float _gestureEnds;
        private float _noteEnds;
        private int _shownCues;
        private bool _isAnswer;

        private InterrogationSystem Room => Game.Interrogation;

        protected override void Build()
        {
            BuildStatus();
            BuildSubtitles();
            BuildSide();
            BuildBottom();
            Room.PhaseChanged += OnPhase;
            Room.LineStarted += OnLine;
            Room.TurnFinished += OnTurn;
        }

        protected override void Refresh()
        {
            _name.Write(Room.Person.Name);
            _tension.fillAmount = Room.Interview.Tension;
            ShowLists();
            OnPhase(Room.Phase);
            if (Room.Interview.Transcript.Count == 0)
            {
                _speaker.Write(string.Empty);
                _line.Write(string.Empty);
                _note.Write(string.Empty);
                _noteEnds = 0f;
            }
        }

        protected override void Update()
        {
            base.Update();
            if (Room.Interview == null)
            {
                return;
            }

            _tension.fillAmount = Mathf.MoveTowards(_tension.fillAmount, Room.Interview.Tension, Time.unscaledDeltaTime * 0.3f);
            if (_isAnswer)
            {
                _line.maxVisibleCharacters = Mathf.CeilToInt(_line.textInfo.characterCount * Room.SpeechProgress);
                ShowGestures();
            }

            _gesture.alpha = Mathf.Clamp01((_gestureEnds - Time.unscaledTime) * 2f);
            float note = Mathf.Clamp01((_noteEnds - Time.unscaledTime) * 2f);
            _noteCard.color = Theme.Ink.WithAlpha(0.85f * note);
            _note.alpha = note;
            if (Game.Controls.Interact.WasPressedThisFrame())
            {
                Room.Skip();
            }
        }

        private void OnDestroy()
        {
            if (Game != null)
            {
                Room.PhaseChanged -= OnPhase;
                Room.LineStarted -= OnLine;
                Room.TurnFinished -= OnTurn;
            }
        }

        private void BuildStatus()
        {
            Image card = Kit.Panel(Root, "Status", Theme.Ink.WithAlpha(0.7f));
            card.Rect().Pin(0f, 1f, new Vector2(40f, -36f), new Vector2(380f, 132f));
            _name = Kit.Label(card.transform, string.Empty, TextStyle.Heading, null, TextAlignmentOptions.Right);
            _name.Rect().Top(42f, 12f, 20f);
            _demeanour = Kit.Label(card.transform, string.Empty, TextStyle.Small, Theme.Amber, TextAlignmentOptions.Right);
            _demeanour.Rect().Top(30f, 54f, 20f);
            _clock = Kit.Label(card.transform, string.Empty, TextStyle.Small, Theme.Dim, TextAlignmentOptions.Left);
            _clock.Rect().Top(30f, 54f, 20f);
            RectTransform meter = Kit.Column(card.transform, "Tension").Top(8f, 100f, 20f);
            _tension = Kit.Meter(meter, Theme.Red);

            _noteCard = Kit.Panel(Root, "Note", Theme.Ink);
            _noteCard.raycastTarget = false;
            _noteCard.Rect().Pin(0f, 1f, new Vector2(40f, -182f), new Vector2(380f, 150f));
            _note = Kit.Label(_noteCard.transform, string.Empty, TextStyle.Small, null, TextAlignmentOptions.TopRight);
            _note.Rect().Fill(20f, 14f, 20f, 14f);
        }

        private void BuildSubtitles()
        {
            Image back = Kit.Picture(Root, "SubtitleShade", Kit.Assets.Find("fade_bottom"), Color.black.WithAlpha(0.85f));
            back.preserveAspect = false;
            back.Rect().Bottom(430f);
            RectTransform area = Kit.Box(Root, "Subtitles").Pin(0f, 0f, new Vector2(60f, 176f), new Vector2(1180f, 190f));
            _gesture = Kit.Label(area, string.Empty, TextStyle.Small, Theme.Dim, TextAlignmentOptions.Right);
            _gesture.Rect().Top(30f);
            _speaker = Kit.Label(area, string.Empty, TextStyle.Body, Theme.Amber, TextAlignmentOptions.Right);
            _speaker.Rect().Top(34f, 32f);
            _line = Kit.Label(area, string.Empty, TextStyle.Heading, null, TextAlignmentOptions.TopRight);
            _line.fontSize = 26f;
            _line.Rect().Fill(0f, 68f, 0f, 0f);
            _line.enableAutoSizing = true;
            _line.fontSizeMax = 26f;
            _line.fontSizeMin = 18f;
        }

        private void BuildSide()
        {
            Image side = Kit.Panel(Root, "Side", Theme.Ink.WithAlpha(0.88f));
            RectTransform rect = side.Rect();
            rect.anchorMin = new Vector2(1f, 0f);
            rect.anchorMax = Vector2.one;
            rect.pivot = new Vector2(1f, 0.5f);
            rect.sizeDelta = new Vector2(560f, -72f);
            rect.anchoredPosition = new Vector2(-40f, 0f);
            _controls = side.gameObject.AddComponent<CanvasGroup>();

            _tableCard = Kit.Panel(side.transform, "Table", Theme.AmberDark.WithAlpha(0.65f));
            _tableCard.Rect().Top(128f, 20f, 20f);
            Kit.Label(_tableCard.transform, "آخر ما قيل", TextStyle.Caption, Theme.Amber, TextAlignmentOptions.TopRight).Rect().Fill(18f, 10f, 18f, 0f);
            _table = Kit.Label(_tableCard.transform, string.Empty, TextStyle.Small, null, TextAlignmentOptions.TopRight);
            _table.Rect().Fill(18f, 38f, 18f, 8f);
            _table.overflowMode = TextOverflowModes.Ellipsis;

            _tabs = new TabRow(Kit, side.transform, "الأسئلة", "الأدلة", "الأقوال");
            _tabs.Root.Top(48f, 162f, 20f);
            _tabs.Changed += _ => ShowTab();

            RectTransform lists = Kit.Box(side.transform, "Lists").Fill(20f, 224f, 20f, 92f);
            _questions = new SelectionList<InterviewQuestion>(Kit, lists, "لا أسئلة مفتوحة.", question => question.Id, Describe);
            _evidence = new SelectionList<EvidenceView>(Kit, lists, "لا أدلة لديك بعد.", item => item.Id, item => Rows.Of(Kit, item));
            _sayings = new SelectionList<StatementView>(Kit, lists, "لم يقل أحد شيئاً بعد.", statement => statement.Id, Describe);
            _questions.Root.Fill();
            _evidence.Root.Fill();
            _sayings.Root.Fill();
            _questions.Picked += question => Do(Room.AskAsync(question.Id));
            _evidence.Picked += _ => UpdateActions();
            _sayings.Picked += _ => UpdateActions();

            RectTransform actions = Kit.Row(side.transform, "Actions", 10f).Bottom(56f, 20f, 20f);
            _primary = Kit.Button(actions, string.Empty, ButtonLook.Plain, OnPrimary);
            _primary.Rect().Prefer(height: 56f, growWidth: 1f);
            _confront = Kit.Button(actions, "مواجهة", ButtonLook.Danger, OnConfront);
            _confront.Rect().Prefer(height: 56f, growWidth: 1f);
        }

        private void BuildBottom()
        {
            RectTransform bottom = Kit.Box(Root, "Bottom").Pin(0f, 0f, new Vector2(60f, 36f), new Vector2(1180f, 126f));
            RectTransform moves = Kit.Row(bottom, "Moves", 10f).Top(54f);
            foreach (KeyValuePair<InterviewMove, string> move in Moves)
            {
                InterviewMove value = move.Key;
                UiButton button = Kit.Button(moves, move.Value, ButtonLook.Plain, () => Do(Room.MakeAsync(value)));
                button.Rect().Prefer(height: 54f, growWidth: 1f);
                _moves[value] = button;
            }

            _input = Kit.Input(bottom, "قل ما تشاء بكلماتك، ثم اضغط Enter", false, 240);
            ((RectTransform)_input.transform).Fill(200f, 68f, 0f, 0f);
            _input.Submitted += OnTyped;
            _leave = Kit.Button(bottom, "إنهاء المقابلة", ButtonLook.Quiet, () => Game.LeaveInterview());
            _leave.Rect().Pin(0f, 0f, Vector2.zero, new Vector2(186f, 58f));
        }

        private static RowContent Describe(InterviewQuestion question)
        {
            return new RowContent
            {
                Title = question.Text,
                Detail = question.TopicLabel,
                Badge = question.WasAsked ? "سُئل" : string.Empty,
                BadgeColor = Theme.Dim,
                IsDim = question.WasAsked
            };
        }

        private RowContent Describe(StatementView statement)
        {
            bool isOwn = statement.PersonId == Room.Person.Id;
            return new RowContent
            {
                Icon = isOwn ? null : Kit.Assets.OfPerson(Session.People.Find(statement.PersonId).Person),
                Title = statement.Text,
                Detail = (isOwn ? string.Empty : statement.PersonName + "، ") + statement.TopicLabel,
                Badge = statement.IsRefuted ? "غير صحيح" : string.Empty,
                BadgeColor = Theme.Red,
                IsDim = statement.IsRefuted
            };
        }

        private void ShowLists()
        {
            Interview interview = Room.Interview;
            _questions.Show(interview.Questions.Where(question => question.EvidenceId == null).OrderBy(question => question.WasAsked).ToList());
            _questions.Select(null);
            _evidence.Show(Session.Scene.Inventory);
            _sayings.Show(Session.People.Statements.OrderByDescending(statement => statement.PersonId == interview.PersonId).ToList());
            _demeanour.Write(interview.Demeanour);
            _clock.Write(Session.Clock.ClockText);
            StatementView onTable = Session.People.Statements.FirstOrDefault(statement => statement.Id == Room.StatementOnTable);
            _table.Write(onTable != null ? "«" + onTable.Text + "»"
                : Room.StatementOnTable != null ? "جواب عابر عن أحد الأدلة."
                : "ابدأ بسؤال. بعد كل إجابة راقب الوجه، ثم صدّق أو شكّك أو واجه بدليل.");
            ShowTab();
        }

        private void ShowTab()
        {
            _questions.Root.gameObject.SetActive(_tabs.Active == Questions);
            _evidence.Root.gameObject.SetActive(_tabs.Active == Evidence);
            _sayings.Root.gameObject.SetActive(_tabs.Active == Sayings);
            UpdateActions();
        }

        private void UpdateActions()
        {
            Interview interview = Room.Interview;
            if (interview == null)
            {
                return;
            }

            bool canConfront = Room.StatementOnTable != null;
            string evidence = _evidence.Selected.FirstOrDefault();
            string saying = _sayings.Selected.FirstOrDefault();
            switch (_tabs.Active)
            {
                case Evidence:
                    _primary.Label.Write("سؤال عنه");
                    _primary.interactable = evidence != null;
                    _confront.interactable = evidence != null && canConfront;
                    break;
                case Sayings:
                    bool isOwn = saying != null && Session.People.Statements.First(s => s.Id == saying).PersonId == interview.PersonId;
                    _primary.Label.Write("العودة إليه");
                    _primary.interactable = isOwn;
                    _confront.interactable = saying != null && !isOwn && canConfront;
                    break;
                default:
                    _primary.Label.Write("اختر سؤالاً");
                    _primary.interactable = false;
                    _confront.interactable = false;
                    break;
            }
        }

        private void OnPrimary()
        {
            if (_tabs.Active == Evidence)
            {
                string id = _evidence.Selected.First();
                Do(Room.AskAsync(Room.Interview.Questions.First(question => question.EvidenceId == id).Id));
            }
            else
            {
                Do(Room.RevisitAsync(_sayings.Selected.First()));
            }
        }

        private void OnConfront()
        {
            Do(Room.AccuseAsync(_tabs.Active == Evidence ? _evidence.Selected.First() : _sayings.Selected.First()));
        }

        private void OnTyped(string text)
        {
            if (Room.Phase == InterviewPhase.Listening)
            {
                _input.Text = string.Empty;
                Do(Room.SayAsync(text));
            }
        }

        private void Do(Task action)
        {
            Game.Watch(action);
        }

        private void OnPhase(InterviewPhase phase)
        {
            bool isListening = phase == InterviewPhase.Listening;
            _controls.interactable = isListening;
            _controls.alpha = isListening ? 1f : 0.45f;
            foreach (UiButton move in _moves.Values)
            {
                move.interactable = isListening;
            }

            if (isListening && Room.Interview != null)
            {
                _moves[InterviewMove.ReadRights].interactable = !Room.Interview.RightsRead;
            }

            _input.IsActive = isListening;
            _leave.interactable = isListening || phase == InterviewPhase.Over;
        }

        private void OnLine(string speaker, string text)
        {
            _speaker.Write(speaker);
            _line.Write(text);
            _isAnswer = speaker == Room.Person.Name;
            _line.maxVisibleCharacters = _isAnswer ? 0 : int.MaxValue;
            _shownCues = 0;
        }

        /// <summary>Puts a gesture into words at the moment it happens. What it means is left to the player.</summary>
        private void ShowGestures()
        {
            Performance performance = Room.Performance;
            if (performance == null || !Game.Settings.DescribeGestures || _shownCues >= performance.Cues.Count)
            {
                return;
            }

            FacialCue cue = performance.Cues[_shownCues];
            if (Room.SpeechProgress >= cue.At)
            {
                _shownCues++;
                _gesture.Write("(" + cue.Caption + ")");
                _gestureEnds = Time.unscaledTime + GestureSeconds;
            }
        }

        private void OnTurn(InterviewTurn turn)
        {
            _isAnswer = false;
            _line.maxVisibleCharacters = int.MaxValue;
            if (!string.IsNullOrEmpty(turn.Note))
            {
                _note.Write(turn.Note);
                _noteEnds = Time.unscaledTime + NoteSeconds;
            }

            ShowLists();
        }
    }
}
