package br.com.condominio.storage;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

/**
 * Foto lida do storage para ser devolvida pela própria API. O MinIO só existe na rede interna: o
 * navegador não alcança URL assinada dele, e assim cada leitura passa pela regra de acesso.
 */
public record StoredPhoto(byte[] content, String contentType) {

  /** Sem cache: a permissão de ver a foto pode mudar e o aparelho pode trocar de usuário. */
  public ResponseEntity<byte[]> toResponse() {
    return ResponseEntity.ok()
        .contentType(MediaType.parseMediaType(contentType))
        .cacheControl(CacheControl.noStore())
        .header("Referrer-Policy", "no-referrer")
        .body(content);
  }
}
