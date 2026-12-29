using System;
using System.Collections.Generic;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;
using CrimeEngine.Gameplay;
using CrimeEngine.Services;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace CrimeEngine.UI
{
    public sealed class MainMenuScreen : ScreenView
    {
        private static readonly string[] DifficultyNames = { "محقق جديد", "محقق متمرس", "قضية العمر" };

        private static readonly string[] DifficultyTexts =
        {
            "جانٍ واحد، وآثار أكثر، وستة أيام لإغلاق الملف.",
            "قد يكون للجاني شريك، والمهلة خمسة أيام.",
            "آثار أقل، ومشتتات أكثر، ونيابة أشد، وأربعة أيام فقط."
        };

        private readonly List<UiButton> _difficulties = new List<UiButton>();
        private readonly List<UiButton> _categories = new List<UiButton>();
        private readonly CrimeCategory[] _categoryValues = (CrimeCategory[])Enum.GetValues(typeof(CrimeCategory));
        private GameObject _start;
        private GameObject _setup;
        private UiButton _continue;
        private TMP_Text _saved;
        private TMP_Text _difficultyText;
        private int _difficulty = 2;
        private CrimeCategory? _category;

        protected override void Build()
        {
            Image fade = Kit.Picture(Root, "Fade", Kit.Assets.Find("fade_right"), Color.black);
            fade.preserveAspect = false;
            fade.Rect().Slice(0.32f, 1f);

            RectTransform title = Kit.Column(Root, "Title", 0f).Pin(1f, 1f, new Vector2(-110f, -130f), new Vector2(900f, 230f));
            Kit.Label(title, "محرك التحقيقات الجنائية", TextStyle.Display);
            Kit.Label(title, "Crime Engine AI", TextStyle.Heading, Theme.Amber);

            BuildStart();
            BuildSetup();
        }

        protected override void Refresh()
        {
            _start.SetActive(true);
            _setup.SetActive(false);
            SaveSummary saved = Game.Cases.Saved;
            _continue.gameObject.SetActive(saved != null);
            _saved.gameObject.SetActive(saved != null);
            if (saved != null)
            {
                _saved.Write(saved.Title + "\n" + saved.Clock + "، المتبقي " + saved.TimeLeft);
            }
        }

        private void BuildStart()
        {
            RectTransform column = Kit.Column(Root, "Start", 12f).Pin(1f, 0f, new Vector2(-110f, 130f), new Vector2(430f, 470f));
            column.GetComponent<VerticalLayoutGroup>().childAlignment = TextAnchor.LowerRight;
            _continue = Kit.Button(column, "متابعة القضية", ButtonLook.Primary, () => Game.ContinueCase());
            _saved = Kit.Label(column, string.Empty, TextStyle.Small, Theme.Dim);
            Kit.Button(column, "قضية جديدة", ButtonLook.Plain, OpenSetup);
            Kit.Button(column, "الإعدادات", ButtonLook.Plain, () => Game.OpenScreen(ScreenKind.Settings));
            Kit.Button(column, "خروج", ButtonLook.Plain, () => Game.Quit());
            _start = column.gameObject;
        }

        private void BuildSetup()
        {
            RectTransform column = Kit.Column(Root, "Setup", 12f).Pin(1f, 0f, new Vector2(-110f, 90f), new Vector2(760f, 600f));
            Kit.Label(column, "الصعوبة", TextStyle.Heading, Theme.Amber);
            RectTransform difficulties = Kit.Row(column, "Difficulties", 10f);
            for (int i = 0; i < DifficultyNames.Length; i++)
            {
                int value = i + 1;
                UiButton button = Kit.Button(difficulties, DifficultyNames[i], ButtonLook.Plain, () => ChooseDifficulty(value));
                button.Rect().Prefer(height: 58f, growWidth: 1f);
                _difficulties.Add(button);
            }

            _difficultyText = Kit.Label(column, string.Empty, TextStyle.Small, Theme.Dim);
            Kit.Box(column, "Space").Prefer(height: 10f);
            Kit.Label(column, "نوع القضية", TextStyle.Heading, Theme.Amber);
            RectTransform row = null;
            for (int i = 0; i <= _categoryValues.Length; i++)
            {
                if (i % 3 == 0)
                {
                    row = Kit.Row(column, "Categories", 10f);
                }

                CrimeCategory? value = i == 0 ? (CrimeCategory?)null : _categoryValues[i - 1];
                UiButton button = Kit.Button(row, value == null ? "أي نوع" : Labels.Of(value.Value), ButtonLook.Plain, () => ChooseCategory(value));
                button.Label.fontSize = Theme.SizeOf(TextStyle.Small);
                button.Rect().Prefer(height: 58f, growWidth: 1f);
                _categories.Add(button);
            }

            Kit.Box(column, "Space").Prefer(height: 10f);
            RectTransform actions = Kit.Row(column, "Actions", 10f);
            Kit.Button(actions, "ابدأ التحقيق", ButtonLook.Primary, () => Game.StartCase(_difficulty, _category)).Rect().Prefer(height: 62f, growWidth: 3f);
            Kit.Button(actions, "رجوع", ButtonLook.Quiet, Refresh).Rect().Prefer(height: 62f, growWidth: 1f);
            _setup = column.gameObject;
        }

        private void OpenSetup()
        {
            _start.SetActive(false);
            _setup.SetActive(true);
            ChooseDifficulty(_difficulty);
            ChooseCategory(_category);
        }

        private void ChooseDifficulty(int value)
        {
            _difficulty = value;
            _difficultyText.Write(DifficultyTexts[value - 1]);
            for (int i = 0; i < _difficulties.Count; i++)
            {
                _difficulties[i].SetChosen(i == value - 1);
            }
        }

        private void ChooseCategory(CrimeCategory? value)
        {
            _category = value;
            for (int i = 0; i < _categories.Count; i++)
            {
                _categories[i].SetChosen(i == 0 ? value == null : value == _categoryValues[i - 1]);
            }
        }
    }
}
