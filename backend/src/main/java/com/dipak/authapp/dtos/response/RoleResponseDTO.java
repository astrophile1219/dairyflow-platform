package com.dipak.authapp.dtos.response;

import lombok.*;

@AllArgsConstructor
@NoArgsConstructor
@Setter
@Getter
@Builder
public class RoleResponseDTO {
    Long id;
    String name;
}
