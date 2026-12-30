package br.com.condominio.feature.setting;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AppSettingRepository extends JpaRepository<AppSetting, UUID> {

  Optional<AppSetting> findByKey(String key);

  /** Trava a linha: usado para marcas de job que não podem rodar duas vezes no mesmo dia. */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select s from AppSetting s where s.key = :key")
  Optional<AppSetting> findByKeyForUpdate(@Param("key") String key);
}
