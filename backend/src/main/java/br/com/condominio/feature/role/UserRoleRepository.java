package br.com.condominio.feature.role;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserRoleRepository extends JpaRepository<UserRole, UserRoleId> {
  List<UserRole> findById_UserId(UUID userId);

  List<UserRole> findById_UserIdIn(Collection<UUID> userIds);

  /**
   * Titulares da role que contam para {@code max_holders}: só usuários ACTIVE e não excluídos (o
   * {@code @SQLRestriction} de User filtra o soft delete). Excluído/desativado não ocupa vaga.
   */
  @Query(
      """
      SELECT COUNT(u.id)
        FROM UserRole ur, User u
       WHERE u.id = ur.id.userId
         AND ur.id.roleId = :roleId
         AND u.status = br.com.condominio.feature.user.UserStatus.ACTIVE
      """)
  long countActiveHolders(@Param("roleId") Short roleId);
}
