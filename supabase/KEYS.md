# Apple 키 (.p8) — 어느 게 무엇인가

이 폴더의 `.p8` 파일은 **둘 다 Apple 개인키**지만 용도가 완전히 다르다.
파일명만 봐서는 구분이 안 되므로(둘 다 `AuthKey_<KeyID>.p8` 형식) 여기에 적어둔다.

서로 바꿔 넣으면 **로그인도 푸시도 동작하지 않는다.** 에러 메시지는 `invalid_client`
한 줄뿐이라 원인 찾기가 어렵다.

| 파일 | Key ID | 용도 | 어디에 넣나 |
|---|---|---|---|
| `AuthKey_JNYL5C25F3.p8` | `JNYL5C25F3` | **APNs 푸시** | Supabase Edge Function Secrets (`send-push`) |
| `AuthKey_RTL4623WSB.p8` | `RTL4623WSB` | **Sign in with Apple** | client secret JWT 를 만들어 Auth > Providers > Apple |

공통 값:

- **Team ID**: `32V76LWQJH`

---

## ⚠️ 재발급이 안 된다

Apple 은 `.p8` 을 **딱 한 번만** 내려준다. 잃어버리면 그 키를 폐기(revoke)하고 새로 만든 뒤
연결된 설정을 전부 다시 해야 한다. 이 폴더는 `.gitignore` 의 `*.p8` 에 걸려 커밋되지 않으므로
**저장소를 새로 클론하면 이 파일들은 따라오지 않는다.** 비밀번호 관리자에도 사본을 둘 것.

## Sign in with Apple — client secret 은 만료된다

Supabase 의 `Secret Key (for OAuth)` 칸은 `.p8` 내용이 아니라 그것으로 **서명한 JWT** 를 받는다.
Apple 이 유효기간을 최대 6개월로 제한하므로 만료 전에 갈아끼워야 한다.

```bash
node scripts/apple-client-secret.mjs \
  --key supabase/AuthKey_RTL4623WSB.p8 \
  --team 32V76LWQJH \
  --kid RTL4623WSB \
  --sid <Services ID>
```

`--sid` 는 Apple Developer > Identifiers 에서 필터를 **Services IDs** 로 바꿔야 보이는 값이다
(기본 필터가 App IDs 라서 안 보인다). `app.moabook` 은 App ID 라 여기 넣으면 안 된다.

**현재 토큰 만료일: 2027-02-23** — 갱신할 때 이 줄도 같이 고칠 것.
