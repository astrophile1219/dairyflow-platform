package com.dipak.authapp.dtos.response;

import com.dipak.authapp.entities.Provider;
import lombok.*;

import java.time.Instant;
import java.util.Set;

@AllArgsConstructor
@NoArgsConstructor
@Setter
@Getter
@Builder
public class UserResponseDTO {
    Long id;
    String email;
    String name;
    String mobile;
    String image;
    Boolean enabled;
    Provider provider;
    Set<RoleResponseDTO> roles;
    Instant createdAt;
    Instant updatedAt;
}
