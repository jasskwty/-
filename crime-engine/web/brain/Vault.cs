using System;
using System.IO;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;

namespace CrimeEngine.Core.Security
{
    /// <summary>The data was changed, cut short or sealed with another key.</summary>
    public sealed class VaultException : Exception
    {
        public VaultException(string message)
            : base(message)
        {
        }
    }

    /// <summary>
    /// The vault of the browser version. Browsers give .NET no AES, so the key stream is made with HMAC-SHA256 in counter
    /// mode. A second HMAC over everything before it detects any change.
    /// </summary>
    public sealed class CaseVault
    {
        public const int SecretSize = 32;

        private const int SaltSize = 16;
        private const int MacSize = 32;

        private readonly byte[] _secret;

        public CaseVault(byte[] secret)
        {
            if (secret == null || secret.Length != SecretSize)
            {
                throw new ArgumentException("The secret must have " + SecretSize + " bytes.", nameof(secret));
            }

            _secret = (byte[])secret.Clone();
        }

        public static byte[] CreateSecret()
        {
            return RandomNumberGenerator.GetBytes(SecretSize);
        }

        public byte[] Seal(string text)
        {
            byte[] salt = RandomNumberGenerator.GetBytes(SaltSize);
            byte[] data = Compress(Encoding.UTF8.GetBytes(text));
            Mask(data, salt);
            var result = new byte[SaltSize + data.Length + MacSize];
            salt.CopyTo(result, 0);
            data.CopyTo(result, SaltSize);
            Sign(salt, result.AsSpan(0, SaltSize + data.Length)).CopyTo(result, SaltSize + data.Length);
            return result;
        }

        public string Open(byte[] sealedData)
        {
            if (sealedData == null || sealedData.Length <= SaltSize + MacSize)
            {
                throw new VaultException("The file is too short.");
            }

            byte[] salt = sealedData[..SaltSize];
            int end = sealedData.Length - MacSize;
            if (!CryptographicOperations.FixedTimeEquals(Sign(salt, sealedData.AsSpan(0, end)), sealedData.AsSpan(end)))
            {
                throw new VaultException("The file was changed or belongs to another browser.");
            }

            byte[] data = sealedData[SaltSize..end];
            Mask(data, salt);
            return Encoding.UTF8.GetString(Decompress(data));
        }

        private byte[] Key(byte[] salt, string purpose)
        {
            byte[] label = Encoding.ASCII.GetBytes("crime-engine/" + purpose);
            var input = new byte[salt.Length + label.Length];
            salt.CopyTo(input, 0);
            label.CopyTo(input, salt.Length);
            return HMACSHA256.HashData(_secret, input);
        }

        private byte[] Sign(byte[] salt, ReadOnlySpan<byte> data)
        {
            return HMACSHA256.HashData(Key(salt, "sign"), data);
        }

        private void Mask(byte[] data, byte[] salt)
        {
            byte[] key = Key(salt, "encrypt");
            for (int block = 0; block * 32 < data.Length; block++)
            {
                byte[] stream = HMACSHA256.HashData(key, BitConverter.GetBytes(block));
                for (int i = 0; i < 32 && block * 32 + i < data.Length; i++)
                {
                    data[block * 32 + i] ^= stream[i];
                }
            }
        }

        private static byte[] Compress(byte[] data)
        {
            using var output = new MemoryStream();
            using (var deflate = new DeflateStream(output, CompressionLevel.Optimal, true))
            {
                deflate.Write(data, 0, data.Length);
            }

            return output.ToArray();
        }

        private static byte[] Decompress(byte[] data)
        {
            using var deflate = new DeflateStream(new MemoryStream(data), CompressionMode.Decompress);
            using var output = new MemoryStream();
            deflate.CopyTo(output);
            return output.ToArray();
        }
    }
}
