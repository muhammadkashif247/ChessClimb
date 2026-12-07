use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use rand::{Rng, RngCore};
use sha2::{Digest, Sha256};

const CODE_CHARS: &[u8] = b"abcdefghijklmnopqrstuvwxyz0123456789";

/// `climb-` followed by six random `[a-z0-9]` characters.
pub fn verification_code() -> String {
    let mut rng = rand::thread_rng();
    let suffix: String = (0..6)
        .map(|_| CODE_CHARS[rng.gen_range(0..CODE_CHARS.len())] as char)
        .collect();
    format!("climb-{suffix}")
}

/// 32 random bytes, base64url without padding.
pub fn session_token() -> String {
    let mut bytes = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut bytes);
    URL_SAFE_NO_PAD.encode(bytes)
}

/// Sessions are stored by the SHA-256 of the token, never the token itself.
pub fn hash_token(token: &str) -> Vec<u8> {
    Sha256::digest(token.as_bytes()).to_vec()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verification_code_has_the_documented_shape() {
        let code = verification_code();
        let suffix = code.strip_prefix("climb-").expect("climb- prefix");
        assert_eq!(suffix.len(), 6);
        assert!(suffix.bytes().all(|b| CODE_CHARS.contains(&b)));
    }

    #[test]
    fn token_hash_is_sha256() {
        // SHA-256("abc") starts with ba7816bf.
        assert_eq!(&hash_token("abc")[..4], &[0xba, 0x78, 0x16, 0xbf]);
        assert_eq!(hash_token("abc").len(), 32);
    }

    #[test]
    fn session_tokens_are_unique_base64url() {
        let (a, b) = (session_token(), session_token());
        assert_ne!(a, b);
        assert_eq!(a.len(), 43);
        assert!(a.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_'));
    }
}
