package com.dipak.authapp.entities;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "tbl_roles")
@AllArgsConstructor
@NoArgsConstructor
@Setter
@Getter
@Builder
public class Role {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, unique = true)
    private String name;

    public String code() {
        return name.startsWith("ROLE_") ? name.substring("ROLE_".length()) : name;
    }
}
