package com.example.grade.auth;

import com.example.grade.common.ApiException;
import com.example.grade.config.AppProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;

/**
 * JWT 签发与校验。算法 HS256、secret 与 Node 版共用同一把，
 * 有效期同一配置——两版后端互发 token 全兼容，回归不用重登。
 */
@Service
public class JwtService {

    private final SecretKey key;
    private final java.time.Duration expires;

    public JwtService(AppProperties props) {
        String secret = props.getJwt().getSecret();
        if (secret == null || secret.isBlank()) {
            // 与 Node 版 config.js required() 同语义：缺配置宁可起不来，也不带病运行
            throw new IllegalStateException("缺少环境变量 JWT_SECRET");
        }
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.expires = props.getJwt().getExpires();
    }

    public String sign(UserPrincipal user) {
        Instant now = Instant.now();
        return Jwts.builder()
                .claim("uid", user.getUid())
                .claim("login", user.getLogin())
                .claim("role", user.getRole())
                .claim("name", user.getName())
                .claim("sno", user.getSno())
                .claim("classId", user.getClassId())
                .claim("title", user.getTitle())
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(expires)))
                // 强制 HS256：与 Node 版 jsonwebtoken 默认算法一致，两版 token 才能互认
                .signWith(key, Jwts.SIG.HS256)
                .compact();
    }

    public UserPrincipal parse(String token) {
        try {
            Claims claims = Jwts.parser().verifyWith(key).build()
                    .parseSignedClaims(token).getPayload();
            return UserPrincipal.fromClaims(claims);
        } catch (JwtException | IllegalArgumentException e) {
            // 过期 / 篡改 / 格式错误一律同一句，不泄露具体原因
            throw new ApiException("UNAUTHORIZED", "登录已失效，请重新登录");
        }
    }
}
