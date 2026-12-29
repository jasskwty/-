using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Model;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace CrimeEngine.UI
{
    /// <summary>The city, its places and the way there.</summary>
    public sealed class MapScreen : ScreenView
    {
        private static readonly Dictionary<EnvironmentKind, Vector2> Offices = new Dictionary<EnvironmentKind, Vector2>
        {
            [EnvironmentKind.Headquarters] = new Vector2(0.47f, 0.52f),
            [EnvironmentKind.InterrogationRoom] = new Vector2(0.52f, 0.44f),
            [EnvironmentKind.ForensicsLab] = new Vector2(0.62f, 0.63f),
            [EnvironmentKind.ProsecutorOffice] = new Vector2(0.36f, 0.66f)
        };

        private static readonly Vector2[] Quarters =
        {
            new Vector2(0.18f, 0.80f), new Vector2(0.80f, 0.78f), new Vector2(0.24f, 0.44f), new Vector2(0.76f, 0.42f),
            new Vector2(0.52f, 0.84f), new Vector2(0.12f, 0.60f), new Vector2(0.88f, 0.58f), new Vector2(0.36f, 0.28f),
            new Vector2(0.62f, 0.26f), new Vector2(0.86f, 0.24f), new Vector2(0.16f, 0.22f), new Vector2(0.68f, 0.88f)
        };

        private readonly Dictionary<string, UiButton> _pins = new Dictionary<string, UiButton>();
        private SelectionList<LocationView> _list;
        private RectTransform _map;
        private TMP_Text _name;
        private TMP_Text _address;
        private TMP_Text _travel;
        private UiButton _go;
        private string _selected;

        protected override void Build()
        {
            RectTransform area = BuildFrame("خريطة المدينة");
            Image map = Kit.Panel(area, "Map", Color.white, null);
            map.sprite = Kit.Assets.Find("city_map");
            map.color = map.sprite != null ? Color.white : Theme.Raised;
            _map = map.Rect().Slice(0f, 0.62f, 0f, 0f, 24f);

            RectTransform side = Kit.Box(area, "Side").Slice(0.62f, 1f, 0f, 0f, 24f);
            _list = new SelectionList<LocationView>(Kit, side, string.Empty, place => place.Id, Describe);
            _list.Root.Fill(0f, 0f, 0f, 214f);
            _list.Picked += place => Select(place.Id);

            Image card = Kit.Panel(side, "Card", Theme.Panel);
            card.Rect().Bottom(200f);
            _name = Kit.Label(card.transform, string.Empty, TextStyle.Heading, null, TextAlignmentOptions.Right);
            _name.Rect().Top(40f, 14f, 22f);
            _address = Kit.Label(card.transform, string.Empty, TextStyle.Small, Theme.Dim, TextAlignmentOptions.Right);
            _address.Rect().Top(30f, 54f, 22f);
            _travel = Kit.Label(card.transform, string.Empty, TextStyle.Small, Theme.Amber, TextAlignmentOptions.Right);
            _travel.Rect().Top(30f, 84f, 22f);
            _go = Kit.Button(card.transform, "انتقال", ButtonLook.Primary, () => Game.Travel(_selected));
            _go.Rect().Bottom(54f, 16f, 22f);
        }

        protected override void Refresh()
        {
            IReadOnlyList<LocationView> places = Session.Scene.Locations;
            _list.Show(places);
            PlacePins(places);
            Select(places.Any(place => place.Id == _selected) ? _selected : Session.Scene.Current.Id);
        }

        private RowContent Describe(LocationView place)
        {
            bool isHere = place.Id == Session.Scene.Current.Id;
            return new RowContent
            {
                Icon = Kit.Assets.Find("place_" + place.Environment),
                IconColor = place.IsAccessible ? Theme.Text : Theme.Dim,
                Title = place.Name,
                Detail = place.Address,
                Badge = isHere ? "أنت هنا" : place.IsAccessible ? string.Empty : "مغلق",
                BadgeColor = isHere ? Theme.Amber : Theme.Dim,
                IsDim = !place.IsAccessible
            };
        }

        private void PlacePins(IReadOnlyList<LocationView> places)
        {
            _map.Clear();
            _pins.Clear();
            var taken = new HashSet<int>();
            foreach (LocationView place in places)
            {
                string id = place.Id;
                UiButton pin = Kit.Button(_map, string.Empty, ButtonLook.Plain, () => Select(id));
                pin.Rect().Pin(0f, 0f, Vector2.zero, new Vector2(48f, 48f));
                Vector2 spot = SpotOf(place, taken);
                pin.Rect().anchorMin = spot;
                pin.Rect().anchorMax = spot;
                pin.Rect().pivot = new Vector2(0.5f, 0.5f);
                Image icon = Kit.Picture(pin.transform, "Icon", Kit.Assets.Find("place_" + place.Environment), place.IsAccessible ? Theme.Text : Theme.Dim);
                icon.Rect().Fill(9f, 9f, 9f, 9f);
                _pins[id] = pin;
            }
        }

        /// <summary>Offices keep their place. Everything else gets a quarter that stays the same through the case.</summary>
        private static Vector2 SpotOf(LocationView place, HashSet<int> taken)
        {
            if (Offices.TryGetValue(place.Environment, out Vector2 fixedSpot))
            {
                return fixedSpot;
            }

            int index = (place.VariationSeed & int.MaxValue) % Quarters.Length;
            while (!taken.Add(index))
            {
                index = (index + 1) % Quarters.Length;
            }

            return Quarters[index];
        }

        private void Select(string id)
        {
            _selected = id;
            _list.Select(id);
            LocationView place = Session.Scene.Find(id);
            bool isHere = id == Session.Scene.Current.Id;
            _name.Write(place.Name);
            _address.Write(place.Address);
            _travel.Write(isHere ? "أنت هنا الآن." : place.IsAccessible ? "مدة الطريق: " + CaseCalendar.Duration(place.TravelMinutes) : place.LockReason);
            _travel.color = place.IsAccessible ? Theme.Amber : Theme.Red;
            _go.interactable = place.IsAccessible && !isHere;
            foreach (KeyValuePair<string, UiButton> pin in _pins)
            {
                pin.Value.SetChosen(pin.Key == id);
            }
        }
    }
}
