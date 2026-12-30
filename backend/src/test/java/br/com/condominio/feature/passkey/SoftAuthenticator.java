package br.com.condominio.feature.passkey;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.upokecenter.cbor.CBORObject;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.security.Signature;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.util.Arrays;
import java.util.Base64;

/**
 * Aparelho de mentira para os testes: gera chave P-256 e responde aos desafios WebAuthn como um
 * autenticador real, com botões para fraudar cada parte (origem, rpId, verificação, contador).
 */
class SoftAuthenticator {

  private static final ObjectMapper JSON = new ObjectMapper();
  private static final int UP = 0x01;
  private static final int UV = 0x04;
  private static final int AT = 0x40;

  final byte[] credentialId = new byte[32];
  final KeyPair keys;
  String origin = "http://localhost:5173";
  String rpId = "localhost";
  boolean userVerified = true;
  long counter = 0;
  byte[] userHandle;

  SoftAuthenticator() {
    try {
      new SecureRandom().nextBytes(credentialId);
      KeyPairGenerator g = KeyPairGenerator.getInstance("EC");
      g.initialize(new ECGenParameterSpec("secp256r1"));
      keys = g.generateKeyPair();
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  JsonNode create(JsonNode publicKey) {
    userHandle = Base64.getUrlDecoder().decode(publicKey.get("user").get("id").asText());
    ECPublicKey pub = (ECPublicKey) keys.getPublic();
    byte[] cose =
        CBORObject.NewMap()
            .Add(1, 2)
            .Add(3, -7)
            .Add(-1, 1)
            .Add(-2, coordinate(pub.getW().getAffineX().toByteArray()))
            .Add(-3, coordinate(pub.getW().getAffineY().toByteArray()))
            .EncodeToBytes();
    byte[] authData =
        concat(
            authenticatorData(AT),
            new byte[16],
            ByteBuffer.allocate(2).putShort((short) credentialId.length).array(),
            credentialId,
            cose);
    byte[] attestation =
        CBORObject.NewMap()
            .Add("fmt", "none")
            .Add("attStmt", CBORObject.NewMap())
            .Add("authData", authData)
            .EncodeToBytes();
    ObjectNode response = JSON.createObjectNode();
    response.put("attestationObject", b64(attestation));
    response.put("clientDataJSON", b64(clientData("webauthn.create", publicKey)));
    response.putArray("transports").add("internal");
    return credential(response);
  }

  JsonNode get(JsonNode publicKey) {
    byte[] clientData = clientData("webauthn.get", publicKey);
    byte[] authData = authenticatorData(0);
    ObjectNode response = JSON.createObjectNode();
    response.put("authenticatorData", b64(authData));
    response.put("clientDataJSON", b64(clientData));
    response.put("signature", b64(sign(concat(authData, sha256(clientData)))));
    response.put("userHandle", b64(userHandle));
    return credential(response);
  }

  private JsonNode credential(ObjectNode response) {
    ObjectNode c = JSON.createObjectNode();
    c.put("id", b64(credentialId));
    c.put("rawId", b64(credentialId));
    c.put("type", "public-key");
    c.set("response", response);
    c.putObject("clientExtensionResults");
    return c;
  }

  private byte[] clientData(String type, JsonNode publicKey) {
    ObjectNode n = JSON.createObjectNode();
    n.put("type", type);
    n.put("challenge", publicKey.get("challenge").asText());
    n.put("origin", origin);
    return n.toString().getBytes(StandardCharsets.UTF_8);
  }

  private byte[] authenticatorData(int extraFlags) {
    int flags = UP | (userVerified ? UV : 0) | extraFlags;
    return concat(
        sha256(rpId.getBytes(StandardCharsets.UTF_8)),
        new byte[] {(byte) flags},
        ByteBuffer.allocate(4).putInt((int) counter).array());
  }

  private byte[] sign(byte[] data) {
    try {
      Signature s = Signature.getInstance("SHA256withECDSA");
      s.initSign(keys.getPrivate());
      s.update(data);
      return s.sign();
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  private static byte[] coordinate(byte[] v) {
    byte[] out = new byte[32];
    int len = Math.min(32, v.length);
    System.arraycopy(v, v.length - len, out, 32 - len, len);
    return out;
  }

  private static byte[] sha256(byte[] in) {
    try {
      return MessageDigest.getInstance("SHA-256").digest(in);
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  private static byte[] concat(byte[]... parts) {
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    Arrays.stream(parts).forEach(out::writeBytes);
    return out.toByteArray();
  }

  private static String b64(byte[] b) {
    return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
  }
}
