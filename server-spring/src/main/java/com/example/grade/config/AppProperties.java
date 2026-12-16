package com.example.grade.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

// 配置集中读取处：其它类不许直接碰 Environment / System.getenv（等价 config.js 的约束）
@ConfigurationProperties(prefix = "app")
public class AppProperties {

    private Jwt jwt = new Jwt();
    private String corsOrigin;

    public Jwt getJwt() { return jwt; }
    public void setJwt(Jwt jwt) { this.jwt = jwt; }

    public String getCorsOrigin() { return corsOrigin; }
    public void setCorsOrigin(String corsOrigin) { this.corsOrigin = corsOrigin; }

    public static class Jwt {
        private String secret;
        // '8h' 这类写法 Spring 能直接解析成 Duration，与 Node 版 JWT_EXPIRES 同源
        private java.time.Duration expires = java.time.Duration.ofHours(8);

        public String getSecret() { return secret; }
        public void setSecret(String secret) { this.secret = secret; }

        public java.time.Duration getExpires() { return expires; }
        public void setExpires(java.time.Duration expires) { this.expires = expires; }
    }
}
