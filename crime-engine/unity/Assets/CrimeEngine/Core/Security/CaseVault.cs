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
    /// Seals a case so nobody reads the solution from a file on disk. AES-256-CBC hides the content and HMAC-SHA256
    /// over everything before it detects any change. The secret is random per installation, so the keys can be derived
    /// from it directly, with a fresh salt every time.
    /// </summary>
    public sealed class CaseVault
    {
        public const int SecretSize = 32;

        private const int SaltSize = 16;
        private const int IvSize = 16;
        private const int MacSize = 32;

        private static readonly byte[] Magic = { (byte)'C', (byte)'E', (byte)'V', (byte)'1' };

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
            return RandomBytes(SecretSize);
        }

        public byte[] Seal(string text)
        {
            byte[] salt = RandomBytes(SaltSize);
            byte[] iv = RandomBytes(IvSize);
            byte[] cipher;
            using (Aes aes = CreateCipher(DeriveKey(salt, "encrypt"), iv))
            using (ICryptoTransform encryptor = aes.CreateEncryptor())
            {
                byte[] plain = Compress(Encoding.UTF8.GetBytes(text));
                cipher = encryptor.TransformFinalBlock(plain, 0, plain.Length);
            }

            var sealedData = new byte[Magic.Length + SaltSize + IvSize + cipher.Length + MacSize];
            int offset = 0;
            Append(sealedData, Magic, ref offset);
            Append(sealedData, salt, ref offset);
            Append(sealedData, iv, ref offset);
            Append(sealedData, cipher, ref offset);
            Append(sealedData, Sign(salt, sealedData, offset), ref offset);
            return sealedData;
        }

        public string Open(byte[] sealedData)
        {
            int header = Magic.Length + SaltSize + IvSize;
            if (sealedData == null || sealedData.Length < header + 16 + MacSize)
            {
                throw new VaultException("The file is too short.");
            }

            for (int i = 0; i < Magic.Length; i++)
            {
                if (sealedData[i] != Magic[i])
                {
                    throw new VaultException("This is not a sealed case.");
                }
            }

            byte[] salt = Slice(sealedData, Magic.Length, SaltSize);
            byte[] iv = Slice(sealedData, Magic.Length + SaltSize, IvSize);
            int signedLength = sealedData.Length - MacSize;
            if (!SameBytes(Sign(salt, sealedData, signedLength), Slice(sealedData, signedLength, MacSize)))
            {
                throw new VaultException("The file was changed or belongs to another installation.");
            }

            using (Aes aes = CreateCipher(DeriveKey(salt, "encrypt"), iv))
            using (ICryptoTransform decryptor = aes.CreateDecryptor())
            {
                byte[] plain = decryptor.TransformFinalBlock(sealedData, header, signedLength - header);
                return Encoding.UTF8.GetString(Decompress(plain));
            }
        }

        private static Aes CreateCipher(byte[] key, byte[] iv)
        {
            Aes aes = Aes.Create();
            aes.KeySize = 256;
            aes.Mode = CipherMode.CBC;
            aes.Padding = PaddingMode.PKCS7;
            aes.Key = key;
            aes.IV = iv;
            return aes;
        }

        private byte[] DeriveKey(byte[] salt, string purpose)
        {
            byte[] label = Encoding.ASCII.GetBytes("crime-engine/" + purpose);
            var input = new byte[salt.Length + label.Length];
            Buffer.BlockCopy(salt, 0, input, 0, salt.Length);
            Buffer.BlockCopy(label, 0, input, salt.Length, label.Length);
            using (var hmac = new HMACSHA256(_secret))
            {
                return hmac.ComputeHash(input);
            }
        }

        private byte[] Sign(byte[] salt, byte[] data, int length)
        {
            using (var hmac = new HMACSHA256(DeriveKey(salt, "sign")))
            {
                return hmac.ComputeHash(data, 0, length);
            }
        }

        /// <summary>Compares every byte regardless of where the first difference is.</summary>
        private static bool SameBytes(byte[] a, byte[] b)
        {
            int difference = a.Length ^ b.Length;
            for (int i = 0; i < a.Length && i < b.Length; i++)
            {
                difference |= a[i] ^ b[i];
            }

            return difference == 0;
        }

        private static byte[] RandomBytes(int count)
        {
            var bytes = new byte[count];
            using (RandomNumberGenerator generator = RandomNumberGenerator.Create())
            {
                generator.GetBytes(bytes);
            }

            return bytes;
        }

        private static byte[] Compress(byte[] data)
        {
            using (var output = new MemoryStream())
            {
                using (var deflate = new DeflateStream(output, CompressionLevel.Optimal, true))
                {
                    deflate.Write(data, 0, data.Length);
                }

                return output.ToArray();
            }
        }

        private static byte[] Decompress(byte[] data)
        {
            using (var input = new MemoryStream(data))
            using (var deflate = new DeflateStream(input, CompressionMode.Decompress))
            using (var output = new MemoryStream())
            {
                deflate.CopyTo(output);
                return output.ToArray();
            }
        }

        private static byte[] Slice(byte[] source, int offset, int count)
        {
            var part = new byte[count];
            Buffer.BlockCopy(source, offset, part, 0, count);
            return part;
        }

        private static void Append(byte[] target, byte[] part, ref int offset)
        {
            Buffer.BlockCopy(part, 0, target, offset, part.Length);
            offset += part.Length;
        }
    }
}
