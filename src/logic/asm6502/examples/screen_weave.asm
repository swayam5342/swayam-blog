; Fills the whole screen again and again with a moving pattern.
; Writes four pixels at a time. Try it at the fastest speed.

SCREEN = $4000          ; 16 KB, so 64 pages, up to $7FFF
PTR    = $10            ; and $11
TIME   = $12

        ORG $0600
        LDA #0
        STA PTR
        STA TIME
FRAME:  LDA #>SCREEN
        STA PTR+1
PAGE:   LDY #0
BYTE:   TYA
        EOR PTR+1       ; mix the column with the page
        CLC
        ADC TIME
        STA (PTR),Y
        INY
        BNE BYTE
        INC PTR+1
        LDA PTR+1
        CMP #>SCREEN+$40
        BNE PAGE
        INC TIME
        JMP FRAME
