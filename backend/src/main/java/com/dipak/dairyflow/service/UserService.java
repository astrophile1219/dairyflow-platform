package com.dipak.dairyflow.service;

import com.dipak.dairyflow.dto.request.StaffProfileRequest;
import com.dipak.dairyflow.dto.request.UserRequest;
import com.dipak.dairyflow.dto.response.UserResponse;

public interface UserService {
    UserResponse createUser(UserRequest userDTO);

    UserResponse currentUser(String email);

    UserResponse confirmMobile(String email, String mobile);

    UserResponse updateProfile(String email, StaffProfileRequest profile);

    void bootstrapAdmin(UserRequest userDTO);
}
