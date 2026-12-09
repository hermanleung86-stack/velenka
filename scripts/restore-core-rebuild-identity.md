# 恢復上一版重整覆蓋的角色身份

由資料庫管理員核對玩家及角色編號，再以原有 `character_core_archive` 備份逐張恢復。命令使用已設定的資料庫連線。預覽列出有差異的欄位及前後值，交易會回滾。

```sh
psql -v character_id='Eva-01' -f scripts/restore-core-rebuild-identity.sql
```

核對預覽及備份後，對同一編號執行並重新載入角色卡。

```sh
psql -v character_id='Eva-01' -v apply=on -f scripts/restore-core-rebuild-identity.sql
```

只會寫回上一版可能覆蓋的身份欄位。編號、擁有權、頭像、外觀、術系及術式沿用現有角色資料。已選屬性、強弱項、HP、Energy、壓力、裝備及重整完成狀態均保留。請在玩家暫停編輯該角色時執行。若預覽沒有列出欄位，請核對編號、有否重整前備份，以及現有身份是否已與備份一致。
