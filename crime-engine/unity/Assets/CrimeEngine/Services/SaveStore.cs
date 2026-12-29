using System;
using System.IO;
using CrimeEngine.Core.Security;
using UnityEngine;

namespace CrimeEngine.Services
{
    /// <summary>What the menu shows about the saved case. It holds nothing secret.</summary>
    [Serializable]
    public sealed class SaveSummary
    {
        public string Title;
        public string Clock;
        public string TimeLeft;
    }

    /// <summary>
    /// Keeps the sealed case on disk. The key is random and belongs to this installation, so a save cannot be read with
    /// a text editor or moved to another computer.
    /// </summary>
    public sealed class SaveStore
    {
        private readonly string _folder;
        private CaseVault _vault;

        public SaveStore(string folder)
        {
            _folder = folder;
            Directory.CreateDirectory(folder);
        }

        public CaseVault Vault => _vault ??= new CaseVault(LoadSecret());

        public bool HasSave => File.Exists(CasePath);

        private string CasePath => Path.Combine(_folder, "case.sealed");

        private string SummaryPath => Path.Combine(_folder, "case.json");

        private string SecretPath => Path.Combine(_folder, "installation.key");

        public SaveSummary ReadSummary()
        {
            return File.Exists(SummaryPath) ? JsonUtility.FromJson<SaveSummary>(File.ReadAllText(SummaryPath)) : null;
        }

        public byte[] Read()
        {
            return File.ReadAllBytes(CasePath);
        }

        public void Write(byte[] sealedCase, SaveSummary summary)
        {
            Replace(CasePath, sealedCase);
            Replace(SummaryPath, System.Text.Encoding.UTF8.GetBytes(JsonUtility.ToJson(summary)));
        }

        public void Delete()
        {
            File.Delete(CasePath);
            File.Delete(SummaryPath);
        }

        private byte[] LoadSecret()
        {
            if (File.Exists(SecretPath))
            {
                byte[] known = File.ReadAllBytes(SecretPath);
                if (known.Length == CaseVault.SecretSize)
                {
                    return known;
                }
            }

            byte[] created = CaseVault.CreateSecret();
            Replace(SecretPath, created);
            return created;
        }

        /// <summary>Writes beside the old file first, so a crash never leaves half a save.</summary>
        private static void Replace(string path, byte[] data)
        {
            string temporary = path + ".new";
            File.WriteAllBytes(temporary, data);
            if (File.Exists(path))
            {
                File.Replace(temporary, path, null);
            }
            else
            {
                File.Move(temporary, path);
            }
        }
    }
}
