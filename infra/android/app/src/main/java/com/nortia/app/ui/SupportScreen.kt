package com.nortia.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Add
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.nortia.app.AppScreen
import com.nortia.app.NortiaViewModel
import com.nortia.app.data.SupportConversation
import com.nortia.app.data.SupportMessage
import com.nortia.app.data.supportMessageLimit
import com.nortia.app.go
import com.nortia.app.i18n.AppLocale
import com.nortia.app.i18n.Strings
import com.nortia.app.loadSupportInbox
import com.nortia.app.loadSupportMessages
import com.nortia.app.say
import com.nortia.app.sendSupportMessage
import com.nortia.app.startSupportConversation
import com.nortia.app.supportAttachmentUrl
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter

private const val THREAD_REFRESH_MS = 8_000L
private const val INBOX_REFRESH_MS = 20_000L

/** Conversaciones con soporte; con `team`, la bandeja del equipo. */
@Composable
fun SupportScreen(args: AppScreen.Support, vm: NortiaViewModel) {
    val session by vm.session.collectAsState()
    val inbox by vm.supportInbox.collectAsState()
    val list = AppScreen.Support(team = args.team)
    val back = if (args.ticketId != null || args.compose) list else AppScreen.Settings
    val conversation = inbox?.firstOrNull { it.id == args.ticketId }

    BackHandler { vm.go(back) }
    LaunchedEffect(args.team) { vm.supportInbox.value = null }
    RefreshWhileVisible(args.team, args.ticketId, INBOX_REFRESH_MS) { vm.loadSupportInbox(args.team) }

    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(Modifier.fillMaxSize().navigationBarsPadding().imePadding()) {
            ScreenTopBar(
                title = when {
                    args.compose -> tr("Escribir a soporte")
                    args.ticketId != null -> conversation?.subject ?: tr("Conversación")
                    args.team -> tr("Bandeja de soporte")
                    else -> tr("Soporte")
                },
                onBack = { vm.go(back) },
                actions = {
                    if (session != null && !args.team && !args.compose && args.ticketId == null) {
                        IconButton(onClick = { vm.go(AppScreen.Support(compose = true)) }) {
                            Icon(Icons.Default.Add, contentDescription = tr("Escribir a soporte"))
                        }
                    }
                },
            )
            when {
                session == null -> Column(Modifier.padding(24.dp)) {
                    Text(tr("Inicia sesión para escribir a soporte."))
                    Spacer(Modifier.height(12.dp))
                    Button(onClick = { vm.go(AppScreen.Login) }) { Text(tr("Entrar")) }
                }
                args.compose -> ComposePane(vm)
                args.ticketId != null -> ThreadPane(args.ticketId, args.team, conversation, vm)
                else -> InboxPane(args.team, inbox, vm)
            }
        }
    }
}

/** Repite [load] mientras la pantalla esté a la vista. */
@Composable
private fun RefreshWhileVisible(key1: Any?, key2: Any?, everyMs: Long, load: suspend () -> Unit) {
    val owner = LocalLifecycleOwner.current
    LaunchedEffect(owner, key1, key2) {
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                load()
                delay(everyMs)
            }
        }
    }
}

@Composable
private fun ColumnScope.InboxPane(team: Boolean, inbox: List<SupportConversation>?, vm: NortiaViewModel) {
    val error by vm.supportError.collectAsState()
    val scope = rememberCoroutineScope()
    if (inbox == null) {
        LoadingOrError(error) { scope.launch { vm.loadSupportInbox(team) } }
        return
    }
    if (inbox.isEmpty()) {
        Column(Modifier.padding(24.dp)) {
            Text(
                if (team) tr("Cuando alguien escriba a soporte, aparecerá aquí.")
                else tr("¿Tienes un problema o sugerencia? Escríbenos y revisaremos tu caso."),
            )
            if (!team) {
                Spacer(Modifier.height(12.dp))
                Button(onClick = { vm.go(AppScreen.Support(compose = true)) }) { Text(tr("Escribir a soporte")) }
            }
        }
        return
    }
    LazyColumn(
        modifier = Modifier.fillMaxWidth().weight(1f).padding(horizontal = 14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        items(inbox, key = { it.id }) { item ->
            Surface(
                modifier = Modifier.fillMaxWidth().clickable {
                    vm.go(AppScreen.Support(team = team, ticketId = item.id))
                },
                shape = RoundedCornerShape(14.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(
                    1.dp,
                    if (item.unread) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                ),
            ) {
                Column(Modifier.padding(14.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            listOfNotNull(item.label, item.person).joinToString(" · "),
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.weight(1f),
                        )
                        Text(
                            if (item.unread) tr("Mensaje nuevo") else supportStatus(item.status),
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = if (item.unread) FontWeight.Bold else FontWeight.Normal,
                        )
                    }
                    Text(
                        item.subject,
                        fontWeight = if (item.unread) FontWeight.Bold else FontWeight.SemiBold,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                    item.lastBody?.let {
                        Text(
                            if (item.lastFromTeam == team) trf("Tú: {0}", it) else it,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                    Text(
                        formatSupportDate(item.lastAt),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

@Composable
private fun ColumnScope.ThreadPane(
    ticketId: String,
    team: Boolean,
    conversation: SupportConversation?,
    vm: NortiaViewModel,
) {
    val messages by vm.supportMessages.collectAsState()
    val error by vm.supportError.collectAsState()
    val busy by vm.supportBusy.collectAsState()
    var draft by rememberSaveable(ticketId) { mutableStateOf("") }
    val listState = rememberLazyListState()
    val scope = rememberCoroutineScope()
    val context = LocalContext.current

    LaunchedEffect(ticketId) { vm.supportMessages.value = null }
    RefreshWhileVisible(ticketId, null, THREAD_REFRESH_MS) { vm.loadSupportMessages(ticketId) }
    LaunchedEffect(messages?.lastOrNull()?.id) {
        val size = messages?.size ?: 0
        if (size > 0) listState.scrollToItem(size - 1)
    }

    conversation?.attachmentPath?.let { path ->
        TextButton(
            onClick = {
                scope.launch {
                    val url = vm.supportAttachmentUrl(path)
                    if (url != null) context.openExternal(url) else vm.say("No pudimos abrir el adjunto.")
                }
            },
            modifier = Modifier.padding(horizontal = 8.dp),
        ) { Text(trf("Adjunto: {0}", conversation.attachmentName ?: "")) }
    }

    val rows = messages
    if (rows == null) {
        Column(Modifier.weight(1f)) {
            LoadingOrError(error) { scope.launch { vm.loadSupportMessages(ticketId) } }
        }
    } else {
        LazyColumn(
            state = listState,
            modifier = Modifier.fillMaxWidth().weight(1f).padding(horizontal = 14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            items(rows, key = { it.id }) { message ->
                MessageBubble(message, mine = message.fromTeam == team, person = conversation?.person)
            }
        }
    }

    if (conversation?.closed == true) {
        Text(
            tr("Esta conversación está cerrada."),
            modifier = Modifier.padding(16.dp),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        return
    }
    Row(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        OutlinedTextField(
            value = draft,
            onValueChange = { draft = it.take(supportMessageLimit(team)) },
            label = { Text(tr("Escribe un mensaje")) },
            maxLines = 5,
            modifier = Modifier.weight(1f),
        )
        IconButton(
            onClick = { vm.sendSupportMessage(ticketId, team, draft) { draft = "" } },
            enabled = !busy && draft.isNotBlank(),
        ) {
            if (busy) {
                CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
            } else {
                Icon(Icons.AutoMirrored.Filled.Send, contentDescription = tr("Enviar mensaje"))
            }
        }
    }
}

@Composable
private fun MessageBubble(message: SupportMessage, mine: Boolean, person: String?) {
    Box(Modifier.fillMaxWidth(), contentAlignment = if (mine) Alignment.CenterEnd else Alignment.CenterStart) {
        Surface(
            modifier = Modifier.widthIn(max = 300.dp),
            shape = RoundedCornerShape(16.dp),
            color = if (mine) MaterialTheme.colorScheme.primary.copy(alpha = 0.14f) else MaterialTheme.colorScheme.surface,
            border = BorderStroke(
                1.dp,
                if (mine) MaterialTheme.colorScheme.primary.copy(alpha = 0.5f) else MaterialTheme.colorScheme.outlineVariant,
            ),
        ) {
            Column(Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
                val author = when {
                    mine -> tr("Tú")
                    message.fromTeam -> tr("Soporte")
                    else -> person ?: tr("Persona")
                }
                Text(
                    "$author · ${formatSupportDate(message.createdAt)}",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Text(message.body)
            }
        }
    }
}

@Composable
private fun ColumnScope.ComposePane(vm: NortiaViewModel) {
    val busy by vm.supportBusy.collectAsState()
    var subject by rememberSaveable { mutableStateOf("") }
    var body by rememberSaveable { mutableStateOf("") }
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .weight(1f)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(
            tr("Te contestaremos aquí mismo, en la app."),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        OutlinedTextField(
            value = subject,
            onValueChange = { subject = it.take(120) },
            label = { Text(tr("Asunto")) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            value = body,
            onValueChange = { body = it.take(supportMessageLimit(team = false)) },
            label = { Text(tr("Mensaje")) },
            minLines = 5,
            modifier = Modifier.fillMaxWidth(),
        )
        Button(
            onClick = { vm.startSupportConversation(subject, body) },
            enabled = !busy && subject.trim().length >= 3 && body.isNotBlank(),
            modifier = Modifier.fillMaxWidth().height(50.dp),
            shape = RoundedCornerShape(12.dp),
        ) { Text(if (busy) tr("Enviando…") else tr("Enviar mensaje")) }
    }
}

@Composable
private fun LoadingOrError(error: String?, onRetry: () -> Unit) {
    Column(Modifier.padding(24.dp)) {
        if (error == null) {
            CircularProgressIndicator(Modifier.size(24.dp), strokeWidth = 2.dp)
        } else {
            Text(error, color = MaterialTheme.colorScheme.error)
            TextButton(onClick = onRetry) { Text(tr("Reintentar")) }
        }
    }
}

private fun supportStatus(status: String): String = Strings.tr(
    when (status) {
        "open" -> "Abierta"
        "in_progress" -> "En curso"
        "waiting_user" -> "Esperando información"
        "resolved" -> "Resuelta"
        else -> "Cerrada"
    },
)

private fun formatSupportDate(value: String): String = try {
    OffsetDateTime.parse(value).atZoneSameInstant(ZoneId.systemDefault())
        .format(DateTimeFormatter.ofPattern("d MMM, HH:mm", AppLocale.locale()))
} catch (_: Exception) {
    ""
}
