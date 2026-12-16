package com.example.grade.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.example.grade.entity.User;

/**
 * users 表持久层：单表增删改查交给 MyBatis-Plus，不写实现类（借鉴 login-lab 的做法）。
 */
public interface UserMapper extends BaseMapper<User> {
}
