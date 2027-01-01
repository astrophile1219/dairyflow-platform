package com.dipak.dairyflow.dto.response;

import com.dipak.dairyflow.entity.Provider;
import java.time.Instant;
import java.util.Set;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@AllArgsConstructor
@NoArgsConstructor
@Setter
@Getter
@Builder
public class UserResponse {
    Long id;
    String email;
    String name;
    String mobile;
    String image;
    Boolean enabled;
    Provider provider;
    Set<RoleResponse> roles;
    Instant createdAt;
    Instant updatedAt;
}
