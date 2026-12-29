package com.dipak.authapp.services;

import com.dipak.authapp.dtos.request.StaffProfile;
import com.dipak.authapp.dtos.request.UserRequestDTO;
import com.dipak.authapp.dtos.response.UserResponseDTO;

public interface UserService {
    UserResponseDTO createUser(UserRequestDTO userDTO);

    UserResponseDTO currentUser(String email);

    UserResponseDTO confirmMobile(String email, String mobile);

    UserResponseDTO updateProfile(String email, StaffProfile profile);

    void bootstrapAdmin(UserRequestDTO userDTO);
}
