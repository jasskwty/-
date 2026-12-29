using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Audio;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace CrimeEngine.UI
{
    /// <summary>
    /// The wall with photographs, items, statements and the thread of time. The player pulls red threads between cards,
    /// and the file answers what it already knows about the two.
    /// </summary>
    public sealed class EvidenceBoardUI : ScreenView
    {
        private const float PersonSpacing = 540f;
        private const float EvidenceSpacing = 252f;
        private const float EvidenceRow = 320f;
        private const int EvidenceColumns = 11;
        private const float NoteRow = 192f;
        private const float TimeSpacing = 290f;
        private const float PanelWidth = 470f;

        /// <summary>How far a card reaches from its pin.</summary>
        private const float CardReach = 330f;

        private static readonly Vector2 WallSize = new Vector2(5400f, 3700f);
        private static readonly Color ThreadColor = new Color(0.76f, 0.1f, 0.09f);
        private static readonly Color NoteColor = new Color(0.93f, 0.85f, 0.56f);
        private static readonly Color RefutedNote = new Color(0.86f, 0.62f, 0.55f);

        private readonly Dictionary<string, BoardCard> _cards = new Dictionary<string, BoardCard>();
        private readonly Dictionary<string, BoardNode> _nodes = new Dictionary<string, BoardNode>();
        private readonly Dictionary<string, Image> _frames = new Dictionary<string, Image>();
        private readonly List<(BoardLink Link, ThreadLine Line)> _threads = new List<(BoardLink, ThreadLine)>();
        private readonly bool[] _isShown = { true, true, true };
        private BoardSurface _surface;
        private RectTransform _wall;
        private RectTransform _timeLayer;
        private RectTransform _cardLayer;
        private RectTransform _threadLayer;
        private RectTransform _pinLayer;
        private RectTransform _hand;
        private ThreadLine _pulled;
        private ScrollArea _details;
        private UiButton _connect;
        private string _selected;
        private bool _isConnecting;
        private bool _wasShown;

        protected override void Build()
        {
            Image back = Kit.Panel(Root, "Wall", Color.white, null);
            back.sprite = Kit.Assets.Find("board_wall");
            back.color = back.sprite != null ? Color.white : Theme.Panel;
            back.type = Image.Type.Tiled;
            back.Rect().Fill(0f, 0f, PanelWidth, 0f);
            back.gameObject.AddComponent<RectMask2D>();
            _surface = back.gameObject.AddComponent<BoardSurface>();
            _wall = Layer(back.transform, "Content");
            _surface.Setup(_wall, WallSize * 0.5f);
            _surface.Clicked += () => Select(null);
            _timeLayer = Layer(_wall, "Time");
            _cardLayer = Layer(_wall, "Cards");
            _threadLayer = Layer(_wall, "Threads");
            _pinLayer = Layer(_wall, "Pins");
            _hand = Kit.Box(_threadLayer, "Hand").Pin(0.5f, 0.5f, Vector2.zero, Vector2.zero);
            _pulled = Kit.Box(_threadLayer, "Pulled").gameObject.AddComponent<ThreadLine>();
            _pulled.raycastTarget = false;
            _pulled.SetLook(ThreadColor, 7f);
            _pulled.gameObject.SetActive(false);
            BuildPanel();
        }

        protected override void Refresh()
        {
            Session.Board.Refresh();
            _isConnecting = false;
            ShowCards();
            ShowThreads();
            ShowTimeline();
            ApplyFilters();
            Select(_selected != null && _cards.ContainsKey(_selected) ? _selected : null);
            if (!_wasShown)
            {
                _wasShown = true;
                _surface.Frame(Occupied());
            }
        }

        /// <summary>The part of the wall where cards hang.</summary>
        private Rect Occupied()
        {
            float left = _cards.Values.Min(card => card.Position.x);
            float right = _cards.Values.Max(card => card.Position.x);
            float bottom = _cards.Values.Min(card => card.Position.y);
            float top = _cards.Values.Max(card => card.Position.y);
            return Rect.MinMaxRect(left - 170f, bottom - CardReach, right + 170f, top + 60f);
        }

        private void BuildPanel()
        {
            Image panel = Kit.Panel(Root, "Panel", Theme.Ink, null);
            RectTransform rect = panel.Rect();
            rect.anchorMin = new Vector2(1f, 0f);
            rect.anchorMax = Vector2.one;
            rect.pivot = new Vector2(1f, 0.5f);
            rect.sizeDelta = new Vector2(PanelWidth, 0f);
            rect.anchoredPosition = Vector2.zero;

            Kit.Label(panel.transform, "لوحة الأدلة", TextStyle.Title, Theme.Amber, TextAlignmentOptions.Right).Rect().Top(56f, 24f, 28f);
            Kit.Button(panel.transform, "إغلاق", ButtonLook.Quiet, () => Game.CloseScreen()).Rect().Pin(0f, 1f, new Vector2(24f, -26f), new Vector2(120f, 50f));

            RectTransform filters = Kit.Row(panel.transform, "Filters", 8f).Top(48f, 96f, 28f);
            string[] names = { "الأدلة", "الأقوال", "الزمن" };
            for (int i = 0; i < names.Length; i++)
            {
                int index = i;
                UiButton filter = null;
                filter = Kit.Button(filters, names[i], ButtonLook.Plain, () =>
                {
                    _isShown[index] = !_isShown[index];
                    filter.SetChosen(_isShown[index]);
                    ApplyFilters();
                });
                filter.Rect().Prefer(height: 48f, growWidth: 1f);
                filter.SetChosen(true);
            }

            _details = Kit.Scroll(panel.transform, "Details", 12f);
            _details.Root.Fill(28f, 164f, 28f, 166f);

            RectTransform actions = Kit.Column(panel.transform, "Actions", 10f).Bottom(124f, 26f, 28f);
            _connect = Kit.Button(actions, "ربط بخيط", ButtonLook.Danger, StartConnecting);
            Kit.Button(actions, "إعادة ترتيب البطاقات", ButtonLook.Quiet, Arrange);
        }

        private RectTransform Layer(Transform parent, string layerName)
        {
            return Kit.Box(parent, layerName).Pin(0.5f, 0.5f, Vector2.zero, WallSize);
        }

        private void ShowCards()
        {
            _cardLayer.Clear();
            _pinLayer.Clear();
            _cards.Clear();
            _frames.Clear();
            _nodes.Clear();
            HashSet<string> refuted = Session.People.Statements.Where(statement => statement.IsRefuted).Select(statement => statement.Id).ToHashSet();
            IReadOnlyList<BoardNode> nodes = Session.Board.Nodes;
            foreach (BoardNode node in nodes)
            {
                _nodes[node.Id] = node;
                _cards[node.Id] = CreateCard(node, refuted.Contains(node.Id));
            }

            // Cards that already have a place come first, so a new card never lands on one of them.
            foreach (BoardNode node in nodes.Where(node => node.Pin != null))
            {
                _cards[node.Id].Position = new Vector2(node.Pin.X, node.Pin.Y);
            }

            var taken = nodes.Where(node => node.Pin != null).Select(node => _cards[node.Id].Position).ToList();
            foreach (BoardNode node in nodes.Where(node => node.Pin == null))
            {
                Vector2 spot = FindFreeSpot(node, taken);
                taken.Add(spot);
                _cards[node.Id].Position = spot;
                Session.Board.MovePin(node.Id, spot.x, spot.y);
            }
        }

        private Vector2 FindFreeSpot(BoardNode node, List<Vector2> taken)
        {
            int index = 0;
            Vector2 spot = SpotOf(node, index);
            while (taken.Any(other => (other - spot).sqrMagnitude < 80f * 80f))
            {
                spot = SpotOf(node, ++index);
            }

            return spot;
        }

        /// <summary>People in the middle, their words below them, and the evidence above.</summary>
        private Vector2 SpotOf(BoardNode node, int index)
        {
            List<string> people = Session.People.All.Select(file => file.Person.Id).ToList();
            float ColumnOf(int person)
            {
                return ((people.Count - 1) * 0.5f - person) * PersonSpacing;
            }

            switch (node.Kind)
            {
                case BoardNodeKind.Person:
                    return new Vector2(ColumnOf(people.IndexOf(node.Id) + index), 90f);
                case BoardNodeKind.Statement:
                    float side = index % 2 == 0 ? 127f : -127f;
                    return new Vector2(ColumnOf(people.IndexOf(node.PictureId)) + side, -260f - index / 2 * NoteRow);
                default:
                    return new Vector2(((EvidenceColumns - 1) * 0.5f - index % EvidenceColumns) * EvidenceSpacing, 420f + index / EvidenceColumns * EvidenceRow);
            }
        }

        private BoardCard CreateCard(BoardNode node, bool isRefuted)
        {
            Image frame;
            switch (node.Kind)
            {
                case BoardNodeKind.Person:
                    PersonView person = Session.People.Find(node.Id).Person;
                    frame = CreatePhoto(Kit.Assets.OfPerson(person), node.Title, new Vector2(250f, 318f), 32f);
                    break;
                case BoardNodeKind.Statement:
                    frame = CreateNote(node, isRefuted);
                    break;
                default:
                    frame = CreatePhoto(Kit.Assets.OfEvidence(node.PictureId), node.Title, new Vector2(232f, 298f), 27f);
                    break;
            }

            // Nothing on a real wall hangs quite straight.
            frame.transform.localRotation = Quaternion.Euler(0f, 0f, StableNoise(node.Id) * 3f);

            Image pin = Kit.Picture(_pinLayer, "Pin", Kit.Assets.Find("pin"), Color.white);
            pin.raycastTarget = true;
            RectTransform pinRect = pin.Rect().Pin(0.5f, 0.5f, Vector2.zero, new Vector2(34f, 34f));
            BoardPinHead head = pinRect.gameObject.AddComponent<BoardPinHead>();
            head.Setup(node.Id);
            head.Pulled += OnPulled;
            head.Dropped += OnDropped;

            BoardCard card = frame.gameObject.AddComponent<BoardCard>();
            card.Setup(node.Id, head);
            card.Clicked += OnCardClicked;
            card.Moved += moved => Session.Board.MovePin(moved.NodeId, moved.Position.x, moved.Position.y);
            _frames[node.Id] = frame;
            return card;
        }

        private Image CreatePhoto(Sprite picture, string title, Vector2 size, float letters)
        {
            Image frame = Kit.Panel(_cardLayer, title, Color.white, "photo");
            RectTransform rect = frame.Rect().Pin(0.5f, 0.5f, Vector2.zero, size);
            rect.pivot = new Vector2(0.5f, 0.95f);
            Image dark = Kit.Panel(frame.transform, "Back", Theme.Raised, null);
            dark.raycastTarget = false;
            dark.Rect().Fill(14f, 12f, 14f, 82f);
            Kit.Picture(dark.transform, "Picture", picture, Color.white).Rect().Fill();
            TMP_Text label = Kit.Label(frame.transform, title, TextStyle.Body, Theme.PaperInk, TextAlignmentOptions.Center);
            label.Rect().Bottom(64f, 14f, 14f);
            FitText(label, letters);
            return frame;
        }

        private Image CreateNote(BoardNode node, bool isRefuted)
        {
            Image frame = Kit.Panel(_cardLayer, node.Title, isRefuted ? RefutedNote : NoteColor, "note");
            RectTransform rect = frame.Rect().Pin(0.5f, 0.5f, Vector2.zero, new Vector2(240f, 170f));
            rect.pivot = new Vector2(0.5f, 0.94f);
            TMP_Text text = Kit.Label(frame.transform, node.Detail, TextStyle.Body, Theme.PaperInk, TextAlignmentOptions.TopRight);
            text.Rect().Fill(16f, 26f, 16f, 18f);
            FitText(text, 24f);
            return frame;
        }

        /// <summary>Handwriting gets smaller when a card has little room.</summary>
        private static void FitText(TMP_Text label, float largest)
        {
            label.enableAutoSizing = true;
            label.fontSizeMin = 14f;
            label.fontSizeMax = largest;
            label.overflowMode = TextOverflowModes.Ellipsis;
        }

        /// <summary>A number from -1 to 1 that never changes for the same card.</summary>
        private static float StableNoise(string id)
        {
            int hash = 17;
            foreach (char letter in id)
            {
                hash = unchecked(hash * 31 + letter);
            }

            return (hash & 1023) / 511.5f - 1f;
        }

        private void ShowThreads()
        {
            foreach ((BoardLink _, ThreadLine line) in _threads)
            {
                Destroy(line.gameObject);
            }

            _threads.Clear();
            foreach (BoardLink link in Session.Board.Links)
            {
                if (_cards.ContainsKey(link.From) && _cards.ContainsKey(link.To))
                {
                    AddThread(link);
                }
            }
        }

        private void AddThread(BoardLink link)
        {
            ThreadLine line = Kit.Box(_threadLayer, "Thread").gameObject.AddComponent<ThreadLine>();
            line.Connect(_cards[link.From].Pin.Rect, _cards[link.To].Pin.Rect);
            bool isProven = link.Result != BoardLinkResult.Hypothesis;
            line.SetLook(isProven ? ThreadColor : ThreadColor.WithAlpha(0.45f), link.Result == BoardLinkResult.Contradiction ? 9f : 6f);
            line.Clicked += () => ShowLink(link);
            _threads.Add((link, line));
        }

        private void ShowTimeline()
        {
            _timeLayer.Clear();
            IReadOnlyList<TimelineEntry> entries = Session.Board.Timeline;
            float width = (entries.Count - 1) * TimeSpacing;
            float y = _cards.Values.Min(card => card.Position.y) - CardReach - 230f;
            Image line = Kit.Panel(_timeLayer, "Line", ThreadColor.WithAlpha(0.8f), null);
            line.raycastTarget = false;
            line.Rect().Pin(0.5f, 0.5f, new Vector2(0f, y), new Vector2(width + 160f, 5f));
            for (int i = 0; i < entries.Count; i++)
            {
                AddMoment(entries[i], new Vector2(width * 0.5f - i * TimeSpacing, y), i % 2 == 0);
            }
        }

        private void AddMoment(TimelineEntry entry, Vector2 at, bool isAbove)
        {
            Color tone = entry.IsRefuted ? Theme.Red : entry.IsVerified ? Theme.Green : Theme.Amber;
            Kit.Picture(_timeLayer, "Dot", Kit.Assets.Find("dot"), tone).Rect().Pin(0.5f, 0.5f, at, new Vector2(22f, 22f));
            Image paper = Kit.Panel(_timeLayer, "Moment", Theme.Paper, "note");
            paper.raycastTarget = false;
            paper.Rect().Pin(0.5f, 0.5f, at + new Vector2(0f, isAbove ? 118f : -118f), new Vector2(280f, 184f));
            string state = entry.IsRefuted ? "، ثبت عدم صحته" : entry.IsVerified ? string.Empty : "، بحسب قوله";
            Kit.Label(paper.transform, entry.Clock + state, TextStyle.Small, entry.IsRefuted ? Theme.Red : Theme.PaperInk, TextAlignmentOptions.TopRight).Rect().Top(32f, 14f, 16f);
            TMP_Text text = Kit.Label(paper.transform, entry.Text, TextStyle.Body, Theme.PaperInk, TextAlignmentOptions.TopRight);
            text.Rect().Fill(16f, 48f, 16f, 18f);
            FitText(text, 23f);
        }

        private void ApplyFilters()
        {
            foreach (BoardNode node in _nodes.Values)
            {
                bool isVisible = node.Kind == BoardNodeKind.Person || _isShown[node.Kind == BoardNodeKind.Statement ? 1 : 0];
                _cards[node.Id].gameObject.SetActive(isVisible);
                _cards[node.Id].Pin.gameObject.SetActive(isVisible);
            }

            foreach ((BoardLink link, ThreadLine line) in _threads)
            {
                line.gameObject.SetActive(_cards[link.From].gameObject.activeSelf && _cards[link.To].gameObject.activeSelf);
            }

            _timeLayer.gameObject.SetActive(_isShown[2]);
        }

        private void Arrange()
        {
            var taken = new List<Vector2>();
            foreach (BoardNode node in _nodes.Values)
            {
                Vector2 spot = FindFreeSpot(node, taken);
                taken.Add(spot);
                _cards[node.Id].Position = spot;
                Session.Board.MovePin(node.Id, spot.x, spot.y);
            }

            ShowTimeline();
            _surface.Frame(Occupied());
        }

        private void OnCardClicked(BoardCard card)
        {
            if (_isConnecting && _selected != null && card.NodeId != _selected)
            {
                Connect(_selected, card.NodeId);
            }
            else
            {
                Select(card.NodeId);
            }
        }

        private void StartConnecting()
        {
            _isConnecting = !_isConnecting;
            _connect.Label.Write(_isConnecting ? "اختر البطاقة الثانية" : "ربط بخيط");
        }

        private void OnPulled(BoardPinHead pin, Vector2 hand)
        {
            if (!_pulled.gameObject.activeSelf)
            {
                Game.Sound.Play(SoundId.ThreadPull, 0.6f);
                _pulled.gameObject.SetActive(true);
                _pulled.transform.SetAsLastSibling();
                _pulled.Connect(pin.Rect, _hand);
            }

            _hand.anchoredPosition = hand;
        }

        private void OnDropped(BoardPinHead pin, GameObject under)
        {
            _pulled.gameObject.SetActive(false);
            if (under == null)
            {
                return;
            }

            BoardCard card = under.GetComponentInParent<BoardCard>();
            BoardPinHead other = under.GetComponentInParent<BoardPinHead>();
            string target = card != null ? card.NodeId : other != null ? other.NodeId : null;
            if (target != null && target != pin.NodeId)
            {
                Connect(pin.NodeId, target);
            }
        }

        private void Connect(string first, string second)
        {
            BoardLink link = Session.Board.Connect(first, second);
            Game.Sound.Play(link.Result == BoardLinkResult.Contradiction ? SoundId.Contradiction : SoundId.PinStick);
            ShowThreads();
            ApplyFilters();
            ShowLink(link);
        }

        private void Select(string nodeId)
        {
            _selected = nodeId;
            ResetConnecting();
            Highlight(nodeId, null);
            _connect.interactable = nodeId != null;
            _details.Content.Clear();
            if (nodeId == null)
            {
                WriteHelp();
            }
            else
            {
                WriteNode(_nodes[nodeId]);
            }

            _details.ToTop();
        }

        private void ShowLink(BoardLink link)
        {
            _selected = null;
            ResetConnecting();
            Highlight(link.From, link.To);
            _connect.interactable = false;
            _details.Content.Clear();
            Kit.Label(_details.Content, NameOf(link.Result), TextStyle.Heading, ColorOf(link.Result));
            Kit.Label(_details.Content, link.Explanation, TextStyle.Body);
            Kit.Divider(_details.Content, Theme.Line);
            WriteEnd(link.From);
            WriteEnd(link.To);
            Kit.Button(_details.Content, "قطع الخيط", ButtonLook.Quiet, () => Cut(link));
            _details.ToTop();
        }

        private void WriteEnd(string nodeId)
        {
            BoardNode node = _nodes[nodeId];
            Kit.Label(_details.Content, node.Title, TextStyle.Body, Theme.Amber);
            Kit.Label(_details.Content, node.Detail, TextStyle.Small, Theme.Dim);
        }

        private void WriteHelp()
        {
            Kit.Label(_details.Content, "اسحب من رأس الدبوس إلى بطاقة أخرى لتربطهما بخيط أحمر.", TextStyle.Body);
            Kit.Label(_details.Content, "الخيط الواضح يعني أن الملف يدعم الصلة، والخيط الباهت مجرد فرضية. يتغير الخيط وحده حين يصل دليل جديد.", TextStyle.Small, Theme.Dim);
            Kit.Label(_details.Content, "اسحب البطاقة لنقلها، واسحب الجدار للتنقل، واستعمل العجلة للتقريب. خط الزمن أسفل البطاقات.", TextStyle.Small, Theme.Dim);
        }

        private void WriteNode(BoardNode node)
        {
            Kit.Label(_details.Content, node.Title, TextStyle.Heading, Theme.Amber);
            Kit.Label(_details.Content, node.Detail, TextStyle.Body);
            if (node.Kind == BoardNodeKind.Person)
            {
                foreach (Finding finding in Session.People.Find(node.Id).Findings)
                {
                    Kit.Label(_details.Content, "• " + finding.Text, TextStyle.Small, Theme.Dim);
                }
            }
            else if (node.Kind == BoardNodeKind.Evidence)
            {
                EvidenceView item = Session.Scene.FindEvidence(node.Id);
                Kit.Label(_details.Content, item.IsExamined ? item.InspectionNote : "لم يُفحص عن قرب بعد.", TextStyle.Small, Theme.Dim);
            }

            foreach ((BoardLink link, ThreadLine _) in _threads.Where(thread => thread.Link.From == node.Id || thread.Link.To == node.Id).ToList())
            {
                BoardNode other = _nodes[link.From == node.Id ? link.To : link.From];
                UiButton button = Kit.Button(_details.Content, NameOf(link.Result) + ": " + other.Title, ButtonLook.Plain, () => ShowLink(link));
                button.Label.fontSize = Theme.SizeOf(TextStyle.Small);
                button.Label.color = ColorOf(link.Result);
            }
        }

        private void Cut(BoardLink link)
        {
            Session.Board.Disconnect(link.From, link.To);
            Game.Sound.Play(SoundId.ThreadPull);
            ShowThreads();
            ApplyFilters();
            Select(null);
        }

        private void ResetConnecting()
        {
            _isConnecting = false;
            _connect.Label.Write("ربط بخيط");
        }

        private void Highlight(string first, string second)
        {
            foreach (KeyValuePair<string, Image> frame in _frames)
            {
                bool isChosen = frame.Key == first || frame.Key == second;
                frame.Value.transform.localScale = isChosen ? new Vector3(1.08f, 1.08f, 1f) : Vector3.one;
            }
        }

        private static string NameOf(BoardLinkResult result)
        {
            switch (result)
            {
                case BoardLinkResult.Contradiction: return "تناقض";
                case BoardLinkResult.Corroboration: return "تأييد";
                case BoardLinkResult.Connection: return "صلة ثابتة";
                case BoardLinkResult.Conflict: return "روايتان متعارضتان";
                default: return "فرضية";
            }
        }

        private static Color ColorOf(BoardLinkResult result)
        {
            switch (result)
            {
                case BoardLinkResult.Contradiction:
                case BoardLinkResult.Conflict:
                    return Theme.Red;
                case BoardLinkResult.Corroboration:
                case BoardLinkResult.Connection:
                    return Theme.Green;
                default:
                    return Theme.Dim;
            }
        }
    }
}
