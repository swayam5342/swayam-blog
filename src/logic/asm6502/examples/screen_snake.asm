; Snake. Click the screen, then steer with W, A, S and D. The first key starts it.
; Every pellet makes the snake longer and a little faster. Play at 1 MHz.
; The score goes to the console when you crash. Space sets up a new game.

SCREEN = $4000
MAP    = $2000          ; one byte for each of the 32 by 32 squares
OUT    = $FF00
READY  = $FF01          ; bit 0 is set when a key is waiting
KEY    = $FF02

; What a square of the map can hold. It is also where its picture starts in TILES.
; A snake square adds the way the snake left it (0 to 3), so the tail can follow.
EMPTY  = $00
SNAKE  = $10
WALL   = $20
FOOD   = $30

PTR    = $10            ; and $11, a place on the screen
SPOT   = $12            ; and $13, a place in the map
CX     = $14            ; the square being worked on
CY     = $15
HX     = $16            ; head
HY     = $17
TX     = $18            ; tail
TY     = $19
DIR    = $1A            ; 0 up, 1 left, 2 down, 3 right
TURNED = $1B            ; set once a turn has been taken for this move
DELAY  = $1C            ; length of the pause between moves
TICKS  = $1D
VALUE  = $1E
SCORE  = $20            ; and $21, in decimal
SEED   = $22            ; and $23

        ORG $0600
        LDA #1
        STA SEED
        STA SEED+1

; ---- set up a game ----
NEW:    LDA #31         ; walls round the edge, nothing inside
        STA CY
ROW:    LDA #31
        STA CX
SQUARE: LDX #WALL
        LDA CX
        BEQ EDGE
        CMP #31
        BEQ EDGE
        LDA CY
        BEQ EDGE
        CMP #31
        BEQ EDGE
        LDX #EMPTY
EDGE:   TXA
        JSR PUT
        DEC CX
        BPL SQUARE
        DEC CY
        BPL ROW

        LDA #0
        STA SCORE
        STA SCORE+1
        LDA #40
        STA DELAY
        LDA #3          ; three squares long, heading right
        STA DIR
        LDA #16
        STA HY
        STA TY
        STA CY
        LDA #8
        STA TX
        STA CX
BODY:   LDA CX
        STA HX
        JSR PUTHEAD
        INC CX
        LDA CX
        CMP #11
        BNE BODY
        JSR FEED
START:  JSR RANDOM      ; the wait makes each game different
        LDA READY
        AND #1
        BEQ START

; ---- one move: pause and watch the keys ----
MOVE:   LDA #0
        STA TURNED
        LDA DELAY
        STA TICKS
TICK:   LDY #64
PAUSE:  JSR RANDOM
        LDA TURNED      ; one turn a move, later keys wait their go
        BNE NO_KEY
        LDA READY
        AND #1
        BEQ NO_KEY
        LDA KEY
        AND #$DF        ; small letters become capitals
        LDX #3
FIND:   CMP KEYS,X
        BEQ FOUND
        DEX
        BPL FIND
        BMI NO_KEY
FOUND:  TXA             ; only a turn to the side counts
        EOR DIR
        LSR A
        BCC NO_KEY
        STX DIR
        INC TURNED
NO_KEY: DEY
        BNE PAUSE
        DEC TICKS
        BNE TICK

; ---- then step forward ----
        JSR ATHEAD
        LDA DIR         ; leave a note of the way we went
        ORA #SNAKE
        STA (SPOT),Y
        LDX DIR
        CLC
        LDA HX
        ADC DX,X
        STA HX
        CLC
        LDA HY
        ADC DY,X
        STA HY
        JSR ATHEAD
        CMP #FOOD
        BEQ EAT

        LDA TX          ; not eating, so the tail moves up
        STA CX
        LDA TY
        STA CY
        JSR LOOK
        AND #3
        TAX
        CLC
        LDA TX
        ADC DX,X
        STA TX
        CLC
        LDA TY
        ADC DY,X
        STA TY
        LDA #EMPTY
        JSR PUT
        JSR ATHEAD      ; a wall, or the snake itself?
        BNE OVER
        JSR PUTHEAD
        JMP MOVE

EAT:    JSR PUTHEAD
        SED
        CLC
        LDA SCORE
        ADC #1
        STA SCORE
        LDA SCORE+1
        ADC #0
        STA SCORE+1
        CLD
        CMP #$08        ; 897 pellets fill all 900 squares
        BNE ROOM
        LDA SCORE
        CMP #$97
        BEQ OVER
ROOM:   LDA DELAY
        CMP #20
        BEQ TOP
        DEC DELAY
TOP:    JSR FEED
        JMP MOVE

; ---- the end ----
OVER:   LDX #0
SAY:    LDA WORDS,X
        BEQ NUMBER
        STA OUT
        INX
        BNE SAY
NUMBER: LDA SCORE+1
        JSR DIGIT
        LDA SCORE
        LSR A
        LSR A
        LSR A
        LSR A
        JSR DIGIT
        LDA SCORE
        JSR DIGIT
        LDA #10
        STA OUT
AGAIN:  LDA KEY         ; 0 when no key is waiting
        CMP #' '
        BNE AGAIN
        JMP NEW

DIGIT:  AND #$0F
        ORA #'0'
        STA OUT
        RTS

; FEED: puts a pellet on a random empty square.
FEED:   JSR RANDOM
        LDA SEED
        AND #31
        STA CX
        LDA SEED+1
        AND #31
        STA CY
        JSR LOOK
        BNE FEED
        LDA #FOOD
        JMP PUT

; RANDOM: steps a 16-bit shift register through all 65,535 values. Keeps X and Y.
RANDOM: LSR SEED+1
        ROR SEED
        BCC RANDOK
        LDA SEED+1
        EOR #$B4
        STA SEED+1
RANDOK: RTS

; LOOK: A = what the map holds at CX, CY. ATHEAD does the same for the head.
ATHEAD: LDA HX
        STA CX
        LDA HY
        STA CY
LOOK:   LDA CY          ; SPOT = MAP + CY * 32 + CX
        LSR A
        LSR A
        LSR A
        ORA #>MAP
        STA SPOT+1
        LDA CY
        ASL A
        ASL A
        ASL A
        ASL A
        ASL A
        ORA CX
        STA SPOT
        LDY #0
        LDA (SPOT),Y
        RTS

; PUT: stores A in the map at CX, CY and draws its picture, 8 by 8 pixels.
PUTHEAD: LDA DIR
        ORA #SNAKE
PUT:    STA VALUE
        JSR LOOK
        LDA VALUE
        STA (SPOT),Y
        AND #$30
        TAX
        LDA CX          ; PTR = SCREEN + CY * 512 + CX * 2
        ASL A
        STA PTR
        LDA CY
        ASL A
        ORA #>SCREEN
        STA PTR+1
LINE:   LDA TILES,X
        STA (PTR),Y
        INX
        INY
        LDA TILES,X
        STA (PTR),Y
        INX
        TYA             ; down one line, which is 64 bytes on
        CLC
        ADC #63
        TAY
        BNE LINE
        INC PTR+1       ; four lines fill a page
        TXA
        AND #$0F
        BNE LINE
        RTS

KEYS:   .byte "WASD"
DX:     .byte 0, $FF, 0, 1
DY:     .byte $FF, 0, 1, 0
WORDS:  .byte "Space to play again. Score: ", 0

TILES:  .fill 16, 0                     ; empty
        .byte $00, $00, $2A, $A8, $2A, $A8, $2A, $A8    ; snake
        .byte $2A, $A8, $2A, $A8, $2A, $A8, $00, $00
        .fill 16, $FF                   ; wall
        .byte $00, $00, $0F, $F0, $35, $5C, $35, $5C    ; pellet
        .byte $35, $5C, $35, $5C, $0F, $F0, $00, $00
